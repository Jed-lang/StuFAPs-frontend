import { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { API_BASE } from './config'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [user, setUser] = useState(null)
  const [permissions, setPermissions] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const storedAuth = localStorage.getItem('isAuthenticated')
    const storedUser = localStorage.getItem('user')
    const storedPerms = localStorage.getItem('permissions')

    if (storedAuth === 'true' && storedUser) {
      setIsAuthenticated(true)
      setUser(JSON.parse(storedUser))
      if (storedPerms) setPermissions(JSON.parse(storedPerms))
    }
    setLoading(false)
  }, [])

  const login = async (username, password) => {
    try {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      })

      if (!res.ok) {
        const error = await res.json().catch(() => ({}))
        return { success: false, message: error.message || 'Invalid credentials' }
      }

      const data = await res.json()
      const userData = data.user || { email }
      const permsData = data.permissions || null

      setIsAuthenticated(true)
      setUser(userData)
      setPermissions(permsData)
      localStorage.setItem('isAuthenticated', 'true')
      localStorage.setItem('user', JSON.stringify(userData))
      if (data.token) localStorage.setItem('auth_token', data.token)
      if (permsData) localStorage.setItem('permissions', JSON.stringify(permsData))

      return { success: true, user: userData, permissions: permsData, must_change_password: userData.must_change_password }
    } catch (err) {
      return { success: false, message: 'Unable to reach server' }
    }
  }

  const logout = async () => {
    try {
      const token = localStorage.getItem('auth_token')
      if (token) {
        await fetch(`${API_BASE}/auth/logout`, {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        })
      }
    } catch (_) { /* ignore logout errors */ }
    setIsAuthenticated(false)
    setUser(null)
    setPermissions(null)
    localStorage.removeItem('isAuthenticated')
    localStorage.removeItem('user')
    localStorage.removeItem('permissions')
    localStorage.removeItem('auth_token')
  }

  // Refresh permissions from server (e.g. after admin changes assignments)
  const refreshPermissions = useCallback(async () => {
    if (!user?.id) return
    try {
      const token = localStorage.getItem('auth_token')
      const res = await fetch(`${API_BASE}/users/${user.id}/permissions`, {
        headers: token ? { 'Authorization': `Bearer ${token}` } : {},
      })
      if (!res.ok) {
        // User was deleted or server error — force logout
        if (res.status === 404) {
          logout()
          return
        }
        return
      }
      const perms = await res.json()

      // If the role changed, force logout so the user gets the correct UI
      const currentRole = permissions?.role
      if (currentRole && perms.role !== currentRole) {
        logout()
        return
      }

      setPermissions(perms)
      localStorage.setItem('permissions', JSON.stringify(perms))
    } catch (err) {
      console.error('Failed to refresh permissions:', err)
    }
  }, [user?.id, permissions?.role])

  // Poll permissions every 30 seconds so admin changes take effect without logout
  const pollRef = useRef(null)
  useEffect(() => {
    if (!isAuthenticated || !user?.id) return
    pollRef.current = setInterval(refreshPermissions, 30000)
    return () => clearInterval(pollRef.current)
  }, [isAuthenticated, user?.id, refreshPermissions])

  /**
   * Check if the user can access a specific section.
   * Sections: 'dashboard', 'students', 'students-add', 'students-edit',
   *           'data-quality-stufaps', 'data-quality-accounting',
   *           'data-quality-cashier', 'logs', 'financial_assistance', 'about_us', 'account-management'
   * Returns: 'full' | 'read-only' | 'none'
   */
  const getAccess = useCallback((section) => {
    if (!permissions) return 'none'
    const role = permissions.role

    // Master admin gets full access to everything
    if (role === 'master_admin') return 'full'

    // Accounting role: data-quality-accounting + sub-aro-nta read-only + about_us read-only
    if (role === 'accounting') {
      if (section === 'data-quality-accounting') return 'full'
      if (section === 'sub-aro-nta') return 'read-only'
      if (section === 'about_us') return 'read-only'
      return 'none'
    }

    // Cashier role: only data-quality-cashier + sub-aro-nta read-only + about_us read-only
    if (role === 'cashier') {
      if (section === 'data-quality-cashier') return 'full'
      if (section === 'sub-aro-nta') return 'read-only'
      if (section === 'about_us') return 'read-only'
      return 'none'
    }

    // StuFAPs role
    if (role === 'stufaps') {
      // Logs and account management are master_admin only
      if (section === 'account-management' || section === 'logs') return 'none'

      // Voucher: full access for stufaps
      if (section === 'voucher') return 'full'

      // About Us: read-only for stufaps
      if (section === 'about_us') return 'read-only'

      // Financial assistance (CMO): read-only for stufaps
      if (section === 'financial_assistance') return 'read-only'

      // SUB-ARO/NTA: full access for stufaps
      if (section === 'sub-aro-nta') return 'full'

      // Data quality sections
      if (section === 'data-quality-accounting') {
        return permissions.accounting_access ? 'full' : 'read-only'
      }
      if (section === 'data-quality-cashier') {
        return permissions.cashier_access ? 'full' : 'read-only'
      }

      // Student-specific permissions
      if (section === 'students-add') {
        return permissions.can_add_students ? 'full' : 'none'
      }
      if (section === 'students-edit') {
        return (permissions.assigned_programs?.length > 0) ? 'full' : 'none'
      }
      if (section === 'disbursements-add') {
        return permissions.can_add_disbursements ? 'full' : 'none'
      }

      // All other sections (dashboard, students, financial assistance, data-quality-stufaps, about_us)
      return permissions.full_access ? 'full' : 'read-only'
    }

    return 'none'
  }, [permissions])

  const clearMustChangePassword = useCallback(() => {
    setUser((prev) => {
      const updated = { ...prev, must_change_password: false }
      localStorage.setItem('user', JSON.stringify(updated))
      return updated
    })
  }, [])

  const value = useMemo(() => ({
    isAuthenticated, user, permissions, login, logout, loading,
    refreshPermissions, getAccess, clearMustChangePassword,
  }), [isAuthenticated, user, permissions, loading, refreshPermissions, getAccess, clearMustChangePassword])

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
