import {
  Typography, Card, Select, InputNumber, Input, Button, Tag, Empty,
  Spin, message, Modal, Space, AutoComplete, Alert,
  Tooltip, Badge, Tabs, Checkbox
} from 'antd'
import {
  FileTextOutlined, DownloadOutlined, PrinterOutlined,
  EditOutlined, CloseOutlined, SortAscendingOutlined,
  SortDescendingOutlined, SearchOutlined, CheckCircleOutlined,
  UserOutlined, WarningOutlined,
  TeamOutlined, HistoryOutlined, EyeOutlined, SyncOutlined,
  CheckOutlined
} from '@ant-design/icons'
import { useState, useEffect, useCallback, useRef } from 'react'
import { API_BASE } from '../lib/config'
import { useRealtime } from '../lib/useRealtime'
import { useAuth } from '../lib/AuthContext'

const { Title, Text } = Typography

// Program default amounts
const PROGRAM_AMOUNTS = {
  'FULL SSP': 40000, 'FULL SSP-GAD': 40000,
  'HALF SSP': 20000, 'HALF SSP-GAD': 20000,
  'FULL PESFA': 60000, 'FULL PESFA-GAD': 60000,
  'HALF PESFA': 30000, 'HALF PESFA-GAD': 30000,
  'COSCHO': 40000,
  'FULL ESTATISTIKOLAR': 40000,
  'HALF ESTATISTIKOLAR': 30000,
  'SIDA-SGP': 55000,
  'MSRS': 105000,
  'MTP-SP': 105000,
  'ACEF-GIAHEP PHEI': 30000,
  'ACEF-GIAHEP SUC': 20000,
  'ACEF-GIAHEP LUC': 20000,
}

const isAcefProgram = (p) => /ACEF/i.test(p)
const isCoschoProgram = (p) => /COSCHO/i.test(p)

// ACEF institutional type helpers
const isAcefPhei = (t) => /^Private$/i.test(t)
const isAcefSuc = (t) => /^SUC$/i.test(t)
const isAcefLuc = (t) => /^LUC$/i.test(t)
const isValidAcefType = (t) => isAcefPhei(t) || isAcefSuc(t) || isAcefLuc(t)
const getAcefGroup = (t) => isAcefPhei(t) ? 'PHEI' : isAcefSuc(t) ? 'SUC' : isAcefLuc(t) ? 'LUC' : null

export default function Voucher() {
  const { permissions } = useAuth()
  const isMasterAdmin = permissions?.role === 'master_admin'
  const [programs, setPrograms] = useState([])
  const [years, setYears] = useState([])
  const [program, setProgram] = useState('')
  const [schoolYear, setSchoolYear] = useState('')
  const [semester, setSemester] = useState('')
  const [customAmount, setCustomAmount] = useState(null)
  const [firstTimer, setFirstTimer] = useState(false)
  const [acefType, setAcefType] = useState('')

  const [availableStudents, setAvailableStudents] = useState([])
  const [selectedStudents, setSelectedStudents] = useState([])
  const [studentSearch, setStudentSearch] = useState('')
  const [sortAsc, setSortAsc] = useState(true)
  const [studentOptions, setStudentOptions] = useState([])
  const [studentsLoading, setStudentsLoading] = useState(false)

  const [generating, setGenerating] = useState(false)
  const [accepting, setAccepting] = useState(false)
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState('')
  const [previewFile, setPreviewFile] = useState('')
  const [previewError, setPreviewError] = useState('')
  const [previewStale, setPreviewStale] = useState(false)

  const [history, setHistory] = useState([])
  const [historySearch, setHistorySearch] = useState('')
  const [historyLoading, setHistoryLoading] = useState(false)
  const [editingTrackingId, setEditingTrackingId] = useState(null)
  const [editingTrackingValue, setEditingTrackingValue] = useState('')
  const [savingTracking, setSavingTracking] = useState(false)

  const [trackingInfo, setTrackingInfo] = useState(null)
  const [trackingStartInput, setTrackingStartInput] = useState(1)
  const [settingTracking, setSettingTracking] = useState(false)
  const [editingNextNo, setEditingNextNo] = useState(false)
  const [nextNoInput, setNextNoInput] = useState(1)

  const [restoredFrom, setRestoredFrom] = useState(null)
  const [historyPage, setHistoryPage] = useState(1)

  const autocompleteRef = useRef(null)
  const abortRef = useRef(null)
  const studentAbortRef = useRef(null)
  const historyScrollRef = useRef(null)

  useEffect(() => {
    fetchPrograms()
    fetchYears()
    loadHistory()
    loadTrackingInfo()
  }, [])

  useRealtime(['VoucherHistory', 'VoucherCounter', 'Student', 'Disbursement'], (silent) => {
    fetchPrograms(); fetchYears(); loadHistory(silent); loadTrackingInfo()
    if (program) loadStudents(silent)
  })

  useEffect(() => {
    if (program) loadStudents()
  }, [program, schoolYear, semester, firstTimer])

  useEffect(() => {
    if (isAcefProgram(program) && acefType) {
      if (acefType === 'Private') {
        setCustomAmount(30000)
      } else {
        setCustomAmount(20000)
      }
    } else if (isCoschoProgram(program)) {
      setCustomAmount(firstTimer ? 70000 : 40000)
    } else if (program && PROGRAM_AMOUNTS[program]) {
      setCustomAmount(PROGRAM_AMOUNTS[program])
    } else {
      setCustomAmount(null)
    }
  }, [program, selectedStudents, firstTimer, acefType])

  const fetchPrograms = async () => {
    try {
      const res = await fetch(`${API_BASE}/voucher/programs`)
      const data = await res.json()
      setPrograms(data)
    } catch { message.error('Failed to load programs') }
  }

  const fetchYears = async () => {
    try {
      const res = await fetch(`${API_BASE}/voucher/years`)
      const data = await res.json()
      setYears(data)
    } catch { message.error('Failed to load years') }
  }

  const clearPreview = useCallback(() => {
    setPdfPreviewUrl(prev => {
      if (prev) URL.revokeObjectURL(prev)
      return ''
    })
    setPreviewFile('')
    setPreviewError('')
    setPreviewStale(false)
  }, [])

  const readErrorMessage = async (res, fallback) => {
    try {
      const data = await res.json()
      if (data?.error) return data.error
      if (data?.message) return data.message
    } catch {
      try {
        const text = await res.text()
        if (text) return text
      } catch {
        // Ignore secondary parsing failures.
      }
    }

    return fallback
  }

  const loadStudents = useCallback(async (silent) => {
    if (!program) {
      setAvailableStudents([])
      setStudentOptions([])
      return
    }

    if (studentAbortRef.current) studentAbortRef.current.abort()
    studentAbortRef.current = new AbortController()
    if (!silent) setStudentsLoading(true)

    try {
      let url = `${API_BASE}/voucher/students?program=${encodeURIComponent(program)}`
      if (schoolYear) url += `&ay=${encodeURIComponent(schoolYear)}`
      if (semester) url += `&semester=${encodeURIComponent(semester)}`
      if (firstTimer && isCoschoProgram(program)) url += `&firstTimer=1`
      const res = await fetch(url, { signal: studentAbortRef.current.signal })
      const data = await res.json()
      setAvailableStudents(data || [])
    } catch (err) {
      if (err.name !== 'AbortError') {
        setAvailableStudents([])
      }
    } finally {
      if (studentAbortRef.current && !studentAbortRef.current.signal.aborted) {
        if (!silent) setStudentsLoading(false)
      }
    }
  }, [program, schoolYear, semester, firstTimer])

  const loadHistory = async (silent) => {
    if (!silent) setHistoryLoading(true)
    try {
      const res = await fetch(`${API_BASE}/voucher/history`)
      const data = await res.json()
      setHistory(data || [])
    } catch { /* ignore */ }
    if (!silent) setHistoryLoading(false)
  }

  const loadTrackingInfo = async () => {
    try {
      const res = await fetch(`${API_BASE}/voucher/tracking-info`)
      const data = await res.json()
      setTrackingInfo(data)
    } catch { /* ignore */ }
  }

  const handleStudentSearch = useCallback((value) => {
    setStudentSearch(value)
  }, [])

  useEffect(() => {
    const query = studentSearch.toLowerCase().trim()
    const selectedIds = new Set(selectedStudents.map(s => String(s.id)))
    const activeNta = selectedStudents.length > 0 ? selectedStudents[0].nta : null
    let filtered = query === ''
      ? availableStudents
      : availableStudents.filter(s =>
          s.fullName.toLowerCase().includes(query) ||
          (s.atmAccount && s.atmAccount.toLowerCase().includes(query))
        )

    if (activeNta) {
      filtered = filtered.filter(s => s.nta === activeNta)
    }

    // For ACEF programs: filter by selected institutional type
    if (isAcefProgram(program)) {
      if (acefType) {
        filtered = filtered.filter(s => {
          if (acefType === 'Private') return isAcefPhei(s.institutionalType)
          if (acefType === 'SUC') return isAcefSuc(s.institutionalType)
          if (acefType === 'LUC') return isAcefLuc(s.institutionalType)
          return false
        })
      } else {
        filtered = []
      }
    }

    setStudentOptions(
      filtered
        .filter(s => !selectedIds.has(String(s.id)))
        .map(s => ({
          value: String(s.id),
          label: (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0, padding: '2px 0' }}>
                <Text strong style={{ fontSize: 13, lineHeight: 1.3, color: '#262626' }}>
                  {s.fullName}
                </Text>
                <Text type="secondary" style={{ fontSize: 11, lineHeight: 1.2 }}>
                  {s.atmAccount || 'No ATM'}
                </Text>
                {s.nta && (
                  <Text type="secondary" style={{ fontSize: 11, lineHeight: 1.2 }}>
                    {isCoschoProgram(program) ? 'NTA' : 'SUB-ARO'}: {s.nta}
                  </Text>
                )}
                {isAcefProgram(program) && s.institutionalType && (
                  <Text type="secondary" style={{ fontSize: 11, lineHeight: 1.2 }}>
                    {s.institutionalType}
                  </Text>
                )}
                {s.voucherTrackingNo && (
                  <Text type="secondary" style={{ fontSize: 11, lineHeight: 1.2, color: '#8c8c8c' }}>
                    {s.voucherTrackingNo}
                  </Text>
                )}
            </div>
          ),
          student: s,
        }))
    )
  }, [availableStudents, selectedStudents, studentSearch, program, acefType])

  const handleSelectStudent = useCallback((value, option) => {
    const student = option.student
    if (!selectedStudents.some(s => String(s.id) === String(student.id))) {
      setSelectedStudents(prev => {
        const next = [...prev, student]
        next.sort((a, b) => a.fullName.localeCompare(b.fullName))
        return next
      })
    }
    setStudentSearch('')
    setStudentOptions([])
    setPreviewStale(true)
    setTimeout(() => autocompleteRef.current?.blur(), 0)
  }, [selectedStudents])

  const removeStudent = useCallback((id) => {
    setPreviewStale(true)
    setSelectedStudents(prev => prev.filter(s => String(s.id) !== String(id)))
  }, [])

  const toggleSort = useCallback(() => {
    setSelectedStudents(prev => {
      const sorted = [...prev].sort((a, b) =>
        sortAsc ? a.fullName.localeCompare(b.fullName) : b.fullName.localeCompare(a.fullName)
      )
      return sorted
    })
    setSortAsc(prev => !prev)
  }, [sortAsc])

  const handleConfigChange = useCallback((setter, value) => {
    if (selectedStudents.length > 0) {
      Modal.confirm({
        title: 'Clear students?',
        content: 'Changing this will clear your selected students. Continue?',
        onOk: () => {
          setter(value)
          if (setter === setProgram) { setFirstTimer(false); setAcefType('') }
          setSelectedStudents([])
          setStudentSearch('')
          setStudentOptions([])
          setRestoredFrom(null)
          clearPreview()
        },
      })
    } else {
      setter(value)
      if (setter === setProgram) { setFirstTimer(false); setAcefType('') }
      setStudentSearch('')
      setStudentOptions([])
      setRestoredFrom(null)
      clearPreview()
    }
  }, [clearPreview, selectedStudents])

  const handleFirstTimerChange = useCallback((checked) => {
    if (selectedStudents.length > 0) {
      Modal.confirm({
        title: 'Clear students?',
        content: 'Toggling First Timer will clear your selected students. Continue?',
        onOk: () => {
          setFirstTimer(checked)
          setSelectedStudents([])
          setStudentSearch('')
          setStudentOptions([])
          setRestoredFrom(null)
          clearPreview()
        },
      })
    } else {
      setFirstTimer(checked)
      setRestoredFrom(null)
      clearPreview()
    }
  }, [clearPreview, selectedStudents])

  const handleSetTrackingStart = async () => {
    if (!trackingStartInput || trackingStartInput < 0) {
      message.error('Please enter a valid starting number')
      return
    }
    setSettingTracking(true)
    try {
      const res = await fetch(`${API_BASE}/voucher/set-tracking-start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ startNumber: trackingStartInput }),
      })
      const data = await res.json()
      if (data.success) {
        message.success(`Tracking number will start at ${trackingStartInput}`)
        loadTrackingInfo()
      } else {
        message.error(data.error || 'Failed to set tracking start')
      }
    } catch {
      message.error('Failed to set tracking start')
    }
    setSettingTracking(false)
  }

  const handleClearAll = () => {
    Modal.confirm({
      title: 'Clear All',
      content: 'Are you sure you want to clear all configurations and selected students?',
      onOk: () => {
        setProgram('')
        setSchoolYear('')
        setSemester('')
        setCustomAmount(null)
        setFirstTimer(false)
        setAcefType('')
        setSelectedStudents([])
        setStudentSearch('')
        setStudentOptions([])
        setRestoredFrom(null)
        clearPreview()
      },
    })
  }

  // ─── Live Preview ───
  const filtersComplete = Boolean(schoolYear && semester && program && customAmount && trackingInfo?.initialized)
  const canGenerate = Boolean(filtersComplete && selectedStudents.length > 0)
  const canFinalize = Boolean(canGenerate && pdfPreviewUrl && !previewStale && !generating)

  const generatePreview = useCallback(async () => {
    if (!canGenerate) return

    if (abortRef.current) abortRef.current.abort()
    abortRef.current = new AbortController()

    setGenerating(true)
    setPreviewError('')

    try {
      const uniqueStudents = selectedStudents.filter((s, i, self) => i === self.findIndex(t => String(t.id) === String(s.id)))
      const res = await fetch(`${API_BASE}/voucher/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: abortRef.current.signal,
        body: JSON.stringify({ schoolYear, semester, scholarshipProgram: program, customAmount, firstTimer, students: uniqueStudents, restoredFrom }),
      })

      if (!res.ok) {
        throw new Error(await readErrorMessage(res, 'Preview failed to generate'))
      }
      const data = await res.json()
      if (data.error) throw new Error(data.error)

      if (data.downloadFile) {
        setPreviewFile(data.downloadFile)
        const pdfRes = await fetch(`${API_BASE}/voucher/download?file=${encodeURIComponent(data.downloadFile)}`, {
          signal: abortRef.current.signal
        })
        if (pdfRes.ok) {
          const blob = await pdfRes.blob()
          const pdfBlob = new Blob([blob], { type: 'application/pdf' })
          const url = URL.createObjectURL(pdfBlob)
          setPdfPreviewUrl(prev => { if (prev) URL.revokeObjectURL(prev); return url })
          setPreviewStale(false)
        }
      }
    } catch (err) {
      if (err.name !== 'AbortError') {
        setPreviewError(err.message || 'Failed to load preview. Please try again.')
      }
    } finally {
      if (abortRef.current && !abortRef.current.signal.aborted) {
        setGenerating(false)
      }
    }
  }, [canGenerate, selectedStudents, schoolYear, semester, program, customAmount, firstTimer])

  useEffect(() => {
    if (!canGenerate) {
      clearPreview()
      setGenerating(false)
      return
    }

    setPreviewStale(true)
    setPdfPreviewUrl(prev => {
      if (prev) URL.revokeObjectURL(prev)
      return ''
    })
    setPreviewError('')
  }, [canGenerate, clearPreview, customAmount, firstTimer, program, schoolYear, selectedStudents, semester])

  useEffect(() => {
    return () => {
      if (pdfPreviewUrl) URL.revokeObjectURL(pdfPreviewUrl)
      if (abortRef.current) abortRef.current.abort()
      if (studentAbortRef.current) studentAbortRef.current.abort()
    }
  }, [])

  // ─── Finalize ───
  const handleFinalize = async () => {
    setAccepting(true)
    try {
      const uniqueStudents = selectedStudents.filter((s, i, self) => i === self.findIndex(t => String(t.id) === String(s.id)))
      const res = await fetch(`${API_BASE}/voucher/accept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ schoolYear, semester, scholarshipProgram: program, customAmount, firstTimer, students: uniqueStudents, previewFile, restoredFrom }),
      })
      
      if (!res.ok) {
        throw new Error(await readErrorMessage(res, 'Failed to finalize voucher'))
      }
      const data = await res.json()
      
      if (data.downloadFile) {
        try {
          const dlRes = await fetch(`${API_BASE}/voucher/download?file=${encodeURIComponent(data.downloadFile)}`)
          if (dlRes.ok) {
            const blob = await dlRes.blob()
            const url = URL.createObjectURL(blob)
            const a = document.createElement('a')
            a.href = url
            a.download = data.downloadFile
            document.body.appendChild(a)
            a.click()
            a.remove()
            URL.revokeObjectURL(url)
          }
        } catch (dlErr) {
          console.error('Download failed:', dlErr)
        }
      }
      message.success('Voucher finalized, logged, and downloaded successfully!')
      loadHistory()
      loadTrackingInfo()
      setSelectedStudents([]) // clear students to prep for next
      setRestoredFrom(null)
    } catch (err) {
      message.error(err.message || 'Error finalizaing voucher')
    }
    setAccepting(false)
  }

  const handleUpdateTrackingNo = async (id) => {
    if (!editingTrackingValue.trim()) {
      message.error('Tracking number cannot be empty')
      return
    }
    setSavingTracking(true)
    try {
      const token = localStorage.getItem('auth_token')
      const res = await fetch(`${API_BASE}/voucher/history/${id}/tracking-number`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ trackingNumber: editingTrackingValue.trim() }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || 'Failed to update tracking number')
      }
      message.success('Tracking number updated')
      setEditingTrackingId(null)
      setEditingTrackingValue('')
      loadHistory()
    } catch (err) {
      message.error(err.message || 'Failed to update tracking number')
    }
    setSavingTracking(false)
  }

  const handleEditHistory = async (id) => {
    try {
      const res = await fetch(`${API_BASE}/voucher/history/${id}`)
      const log = await res.json()
      if (!log) { message.error('Unable to restore this entry.'); return }
      setSchoolYear(log.school_year || '')
      setSemester(log.semester || '')
      setProgram(log.program || '')
      setCustomAmount(log.custom_amount || null)
      const students = (log.students || [])
        .filter((s, i, self) => i === self.findIndex(t => String(t.id) === String(s.id)))
        .map(s => ({ ...s, voucherTrackingNo: undefined })) // strip old tracking — finalize assigns current number
      setSelectedStudents(students)
      setRestoredFrom(log.tracking_number || null)
      setPreviewStale(true)
      message.success('Previous work restored. Click Refresh Preview when ready.')
    } catch { message.error('Failed to restore entry.') }
  }

  const studentsWithVoucher = selectedStudents.filter(s => s.voucherTrackingNo)
  const filteredHistory = historySearch
    ? history.filter(h =>
        (h.program || '').toLowerCase().includes(historySearch.toLowerCase()) ||
        (h.semester || '').toLowerCase().includes(historySearch.toLowerCase()) ||
        (h.school_year || '').toLowerCase().includes(historySearch.toLowerCase()) ||
        (h.file_name || '').toLowerCase().includes(historySearch.toLowerCase()) ||
        (h.tracking_number || '').toLowerCase().includes(historySearch.toLowerCase())
      )
    : history

  useEffect(() => {
    setHistoryPage(1)
  }, [historySearch, history])

  const visibleHistory = filteredHistory.slice(0, historyPage * 20)

  const handleHistoryScroll = useCallback((event) => {
    const { scrollTop, scrollHeight, clientHeight } = event.currentTarget
    if (scrollHeight - scrollTop - clientHeight < 80 && visibleHistory.length < filteredHistory.length) {
      setHistoryPage(page => page + 1)
    }
  }, [visibleHistory.length, filteredHistory.length])

  const items = [
    {
      key: '1',
      label: (
        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <EyeOutlined /> Live Preview
        </span>
      ),
      children: (
        <div style={{ height: '75vh', display: 'flex', flexDirection: 'column' }}>
          {generating ? (
            <Spin tip="Generating preview..." size="large" spinning={true}>
              <div style={{ flex: 1, minHeight: '75vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#fafafa', borderRadius: 8 }} />
            </Spin>
          ) : previewError ? (
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: '#fff2f0', border: '2px dashed #ffccc7', borderRadius: 8 }}>
              <WarningOutlined style={{ fontSize: 40, color: '#ff4d4f', marginBottom: 12 }} />
              <Typography.Text type="danger">{previewError}</Typography.Text>
            </div>
          ) : pdfPreviewUrl ? (
            <iframe
              title="Voucher PDF Preview"
              src={pdfPreviewUrl + '#toolbar=0&navpanes=0'}
              style={{ flex: 1, width: '100%', border: '1px solid #e8e8e8', borderRadius: 8 }}
            />
          ) : (
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: '#fafafa', border: '2px dashed #d9d9d9', borderRadius: 8 }}>
              <FileTextOutlined style={{ fontSize: 60, color: '#bfbfbf', marginBottom: 16 }} />
              <Typography.Text style={{ fontSize: 16, color: '#8c8c8c' }}>
                Complete configuration and add students to preview the voucher
              </Typography.Text>
            </div>
          )}
        </div>
      ),
    },
    {
      key: '2',
      label: (
        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <HistoryOutlined /> Generated Logs
        </span>
      ),
      children: (
        <div>
          <Input
            placeholder="Search by program, semester, year, tracking no..."
            prefix={<SearchOutlined style={{ color: '#bbb' }} />}
            value={historySearch}
            onChange={e => setHistorySearch(e.target.value)}
            allowClear
            style={{ marginBottom: 16, maxWidth: 360 }}
          />
          <style>{`
            .voucher-logs-scroll { overflow-y: auto; scrollbar-width: thin; scrollbar-color: #bfbfbf #f0f0f0; }
            .voucher-logs-scroll::-webkit-scrollbar { width: 8px; }
            .voucher-logs-scroll::-webkit-scrollbar-track { background: #f0f0f0; border-radius: 4px; }
            .voucher-logs-scroll::-webkit-scrollbar-thumb { background: #bfbfbf; border-radius: 4px; }
            .voucher-logs-scroll::-webkit-scrollbar-thumb:hover { background: #999; }
          `}</style>
          {historyLoading ? (
            <div style={{ textAlign: 'center', padding: 40 }}><Spin /></div>
          ) : filteredHistory.length === 0 ? (
            <Empty description="No generated vouchers yet" image={Empty.PRESENTED_IMAGE_SIMPLE} />
          ) : (
            <div
              className="voucher-logs-scroll"
              ref={historyScrollRef}
              onScroll={handleHistoryScroll}
              style={{ maxHeight: 'calc(100vh - 260px)', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10, paddingRight: 8, paddingBottom: 24 }}
            >
              {visibleHistory.map(log => {
                const studentCount = log.student_count ?? (log.students || []).length
                const totalAmt = log.total_amount ? `₱${Number(log.total_amount).toLocaleString('en-PH', { minimumFractionDigits: 2 })}` : null
                const perStudent = log.custom_amount ? `₱${Number(log.custom_amount).toLocaleString('en-PH')}` : null
                const createdDate = log.created_at ? new Date(log.created_at) : null
                const editedDate = log.last_edited ? new Date(log.last_edited) : null

                return (
                  <div key={log.id} style={{
                    background: '#fff', border: '1px solid #e8e8e8', borderRadius: 8,
                    transition: 'box-shadow 0.2s',
                  }}
                  onMouseEnter={e => e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.06)'}
                  onMouseLeave={e => e.currentTarget.style.boxShadow = 'none'}
                  >
                    {/* Header bar */}
                    <div style={{
                      padding: '10px 16px', background: '#fafafa', borderBottom: '1px solid #f0f0f0', borderTopLeftRadius: 8, borderTopRightRadius: 8,
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <Text strong style={{ fontSize: 13 }}>{log.program}</Text>
                        <Tag style={{ margin: 0, fontSize: 11 }}>{log.semester === 'First' ? '1st Sem' : log.semester === 'Second' ? '2nd Sem' : log.semester}</Tag>
                        <Tag style={{ margin: 0, fontSize: 11 }}>AY {log.school_year}</Tag>
                        {log.tracking_number && (
                          <Tag color="blue" bordered={false} style={{ margin: 0, fontWeight: 600, fontSize: 12 }}>{log.tracking_number}</Tag>
                        )}
                      </div>
                      <Space size="small">
                        <Button size="small" type="default" icon={<EditOutlined />} onClick={() => handleEditHistory(log.id)}>Restore</Button>
                      </Space>
                    </div>

                    {/* Details body */}
                    <div style={{ padding: '12px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16 }}>
                      {/* Stats */}
                      <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                          <Text type="secondary" style={{ fontSize: 11, marginBottom: 2 }}>Students</Text>
                          <Text strong style={{ fontSize: 14 }}>{studentCount}</Text>
                        </div>
                        {totalAmt && (
                          <div style={{ display: 'flex', flexDirection: 'column' }}>
                            <Text type="secondary" style={{ fontSize: 11, marginBottom: 2 }}>Total Amount</Text>
                            <Text strong style={{ fontSize: 14, color: '#389e0d' }}>{totalAmt}</Text>
                          </div>
                        )}
                        {perStudent && (
                          <div style={{ display: 'flex', flexDirection: 'column' }}>
                            <Text type="secondary" style={{ fontSize: 11, marginBottom: 2 }}>Per Student</Text>
                            <Text style={{ fontSize: 13 }}>{perStudent}</Text>
                          </div>
                        )}
                        {log.ref_number && (
                          <div style={{ display: 'flex', flexDirection: 'column' }}>
                            <Text type="secondary" style={{ fontSize: 11, marginBottom: 2 }}>Ref No.</Text>
                            <Text style={{ fontSize: 13 }}>{log.ref_number}</Text>
                          </div>
                        )}
                      </div>

                      {/* Meta info */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-end', textAlign: 'right' }}>
                        {createdDate && (
                          <Text type="secondary" style={{ fontSize: 12 }}>
                            {createdDate.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })} at {createdDate.toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit' })}
                          </Text>
                        )}
                        {(log.generated_by || editedDate || log.edited_from) && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                            {log.generated_by && (
                              <Text type="secondary" style={{ fontSize: 12 }}>
                                <UserOutlined style={{ marginRight: 4 }} />{log.generated_by}
                              </Text>
                            )}
                            {editedDate && (
                              <Text style={{ fontSize: 12, color: '#1890ff', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                <span>·</span>
                                <EditOutlined />
                                <span>Edited {editedDate.toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit' })}</span>
                              </Text>
                            )}
                            {log.edited_from && !editedDate && (
                              <Text style={{ fontSize: 12, color: '#1890ff', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                <span>·</span>
                                <HistoryOutlined />
                                <span>Restored from <strong style={{ color: '#0958d9' }}>{log.edited_from}</strong></span>
                              </Text>
                            )}
                            {log.edited_from && editedDate && (
                              <Text style={{ fontSize: 12, color: '#1890ff', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                <span>·</span>
                                <HistoryOutlined />
                                <span>Restored from <strong style={{ color: '#0958d9' }}>{log.edited_from}</strong></span>
                              </Text>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Download link */}
                    {log.file_name && (
                      <div style={{ padding: '8px 16px', background: '#fff', borderTop: '1px dashed #f0f0f0', borderBottomLeftRadius: 8, borderBottomRightRadius: 8 }}>
                        <a href="#" onClick={async (e) => {
                          e.preventDefault()
                          try {
                            const fileName = log.file_name
                            const res = await fetch(`${API_BASE}/voucher/download?file=${encodeURIComponent(fileName)}`)
                            if (!res.ok) throw new Error('Download failed')
                            const blob = await res.blob()
                            const url = URL.createObjectURL(blob)
                            const a = document.createElement('a')
                            a.href = url
                            a.download = fileName
                            document.body.appendChild(a)
                            a.click()
                            a.remove()
                            URL.revokeObjectURL(url)
                          } catch (err) {
                            message.error('Failed to download voucher PDF')
                          }
                        }} style={{ fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6, color: '#1677ff', fontWeight: 500, cursor: 'pointer' }}>
                          <DownloadOutlined /> Download Voucher PDF
                        </a>
                      </div>
                    )}
                  </div>
                )
              })}
              {visibleHistory.length < filteredHistory.length && (
                <div style={{ padding: '12px 16px', textAlign: 'center', color: '#8c8c8c' }}>
                  Loading more logs...
                </div>
              )}
            </div>
          )}
        </div>
      ),
    }
  ];

  return (
    <div style={{ padding: '0', background: '#f5f5f5', minHeight: 'calc(100vh - 72px)', display: 'flex', flexDirection: 'column' }}>
      
      {/* HEADER / CONFIG BAR */}
      <Card style={{ margin: 0, borderRadius: 0, borderBottom: '1px solid #e8e8e8' }} styles={{ body: { padding: '20px 24px' } }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
          <div>
            <Title level={3} style={{ margin: 0 }}>Automated Voucher System</Title>
            <Text type="secondary">Generate completely formatted disbursement vouchers and logs</Text>
          </div>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            {trackingInfo && trackingInfo.initialized ? (
              editingNextNo ? (
                <Space size={4} style={{ marginRight: 8 }}>
                  <Text type="secondary" style={{ whiteSpace: 'nowrap' }}>Next No:</Text>
                  <InputNumber
                    size="small"
                    min={1}
                    value={nextNoInput}
                    onChange={setNextNoInput}
                    onPressEnter={async () => {
                      if (!nextNoInput || nextNoInput < 1) { message.error('Enter a valid number'); return }
                      setSettingTracking(true)
                      try {
                        const res = await fetch(`${API_BASE}/voucher/set-tracking-start`, {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ startNumber: nextNoInput }),
                        })
                        const data = await res.json()
                        if (data.success) {
                          message.success(`Tracking number updated to start at ${nextNoInput}`)
                          loadTrackingInfo()
                          setEditingNextNo(false)
                        } else { message.error(data.error || 'Failed') }
                      } catch { message.error('Failed to update') }
                      setSettingTracking(false)
                    }}
                    style={{ width: 100 }}
                    autoFocus
                  />
                  <Button type="primary" size="small" icon={<CheckOutlined />} loading={settingTracking}
                    onClick={async () => {
                      if (!nextNoInput || nextNoInput < 1) { message.error('Enter a valid number'); return }
                      setSettingTracking(true)
                      try {
                        const res = await fetch(`${API_BASE}/voucher/set-tracking-start`, {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ startNumber: nextNoInput }),
                        })
                        const data = await res.json()
                        if (data.success) {
                          message.success(`Tracking number updated to start at ${nextNoInput}`)
                          loadTrackingInfo()
                          setEditingNextNo(false)
                        } else { message.error(data.error || 'Failed') }
                      } catch { message.error('Failed to update') }
                      setSettingTracking(false)
                    }}
                  />
                  <Button size="small" icon={<CloseOutlined />} onClick={() => setEditingNextNo(false)} />
                </Space>
              ) : (
                <Badge status="processing" text={
                  <Text type="secondary" style={{ cursor: isMasterAdmin ? 'pointer' : 'default' }}
                    onClick={isMasterAdmin ? () => { setNextNoInput(trackingInfo.currentValue + 1); setEditingNextNo(true) } : undefined}
                  >
                    Next No: <strong style={{ color: '#1890ff' }}>StuFAPs-{new Date().getFullYear()}-{String(trackingInfo.currentValue + 1).padStart(4, '0')}</strong>
                    {isMasterAdmin && <EditOutlined style={{ marginLeft: 6, fontSize: 11, color: '#1890ff' }} />}
                  </Text>
                } style={{ marginRight: 8 }} />
              )
            ) : null}
            <Button onClick={handleClearAll}>Reset</Button>
            <Button
              icon={<SyncOutlined spin={generating} />}
              onClick={generatePreview}
              loading={generating}
              disabled={!canGenerate || accepting || !filtersComplete}
            >
              {previewStale || !pdfPreviewUrl ? 'Refresh Preview' : 'Preview Ready'}
            </Button>
            <Tooltip title={canGenerate && !canFinalize ? 'Preview the voucher first before finalizing' : !filtersComplete ? 'Complete all filters first' : !selectedStudents.length ? 'Add students first' : ''}>
              <Button
                type="primary"
                size="large"
                icon={<CheckCircleOutlined />}
                onClick={handleFinalize}
                loading={accepting}
                disabled={!canFinalize}
                style={{ background: '#52c41a', borderColor: '#52c41a' }}
              >
                Finalize & Download
              </Button>
            </Tooltip>
          </div>
        </div>

        {restoredFrom && (
          <Alert
            type="info" showIcon style={{ marginBottom: 16 }}
            message={`Restoring from ${restoredFrom}`}
            description="You are currently editing a restored voucher. The finalized document will show this tracking number sequence, but flag that it was derived from a previous one."
          />
        )}

        {/* Tracking Init Alert */}
        {trackingInfo && !trackingInfo.initialized && (
          <Alert
            type="warning" showIcon style={{ marginBottom: 16 }}
            message="Required: Set Tracking Initializer"
            description={
              <Space style={{ marginTop: 8 }}>
                <span>Starting sequence number:</span>
                <InputNumber min={1} value={trackingStartInput} onChange={setTrackingStartInput} />
                <Button type="primary" size="small" loading={settingTracking} onClick={handleSetTrackingStart}>Initialize</Button>
              </Space>
            }
          />
        )}

        <div style={{ display: 'flex', gap: 16, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div style={{ flex: '1 1 200px' }}>
            <Text type="secondary" style={{ display: 'block', fontSize: 13, marginBottom: 4 }}>Program</Text>
            <Select style={{ width: '100%' }} size="large" showSearch placeholder="Select a program" value={program} onChange={(v) => handleConfigChange(setProgram, v)} options={programs.map(p => ({ value: p, label: p.replace('ESTATISTIKOLAR', 'ESTAT') }))} />
          </div>
          <div style={{ flex: '0 1 160px' }}>
            <Text type="secondary" style={{ display: 'block', fontSize: 13, marginBottom: 4 }}>Semester</Text>
            <Select style={{ width: '100%' }} size="large" placeholder="Select semester" value={semester} onChange={(v) => handleConfigChange(setSemester, v)} options={[{ value: 'First', label: '1st Sem' }, { value: 'Second', label: '2nd Sem' }]} />
          </div>
          <div style={{ flex: '0 1 160px' }}>
            <Text type="secondary" style={{ display: 'block', fontSize: 13, marginBottom: 4 }}>Academic Year</Text>
            <Select style={{ width: '100%' }} size="large" placeholder="Select academic year" value={schoolYear} onChange={(v) => handleConfigChange(setSchoolYear, v)} options={years.map(y => ({ value: y, label: `AY ${y}` }))} />
          </div>
          <div style={{ flex: '0 1 160px' }}>
            <Text type="secondary" style={{ display: 'block', fontSize: 13, marginBottom: 4 }}>Per Student (₱)</Text>
            <InputNumber style={{ width: '100%' }} size="large" value={customAmount} onChange={setCustomAmount} formatter={v => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')} disabled={isCoschoProgram(program) || isAcefProgram(program)} />
          </div>
          {isCoschoProgram(program) && (
            <div style={{ flex: '0 0 auto', display: 'flex', alignItems: 'flex-end', paddingBottom: 4 }}>
              <Checkbox checked={firstTimer} onChange={(e) => handleFirstTimerChange(e.target.checked)}>
                <Text strong style={{ fontSize: 13 }}>First Timer</Text>
              </Checkbox>
            </div>
          )}
          {isAcefProgram(program) && (
            <div style={{ flex: '0 1 160px' }}>
              <Text type="secondary" style={{ display: 'block', fontSize: 13, marginBottom: 4 }}>Institutional Type</Text>
              <Select
                style={{ width: '100%' }}
                size="large"
                placeholder="Select type"
                value={acefType || undefined}
                onChange={(v) => handleConfigChange(setAcefType, v)}
                options={[
                  { value: 'Private', label: 'Private (PHEI)' },
                  { value: 'SUC', label: 'SUC' },
                  { value: 'LUC', label: 'LUC' },
                ]}
              />
            </div>
          )}
        </div>
      </Card>

      {/* BODY GRID */}
      <div style={{ display: 'grid', gridTemplateColumns: '400px 1fr', flex: 1 }}>
        
        {/* LEFT BAR: STUDENTS */}
        <div style={{ borderRight: '1px solid #e8e8e8', background: '#fff', display: 'flex', flexDirection: 'column' }}>
          <div style={{ padding: '20px 24px', borderBottom: '1px solid #f0f0f0' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <Text strong style={{ fontSize: 15, whiteSpace: 'nowrap' }}>
                <TeamOutlined style={{ marginRight: 8, color: '#1677ff' }} />Beneficiaries
              </Text>
              {selectedStudents.length > 0 && selectedStudents[0].nta && (
                <Tag color="blue" style={{ fontSize: 12, padding: '1px 8px', fontWeight: 600, margin: 0, flexShrink: 0 }}>
                  {isCoschoProgram(program) ? 'NTA' : 'SUB-ARO'}: {selectedStudents[0].nta}
                </Tag>
              )}
              {isAcefProgram(program) && acefType && (
                <Tag color="green" style={{ fontSize: 12, padding: '1px 8px', fontWeight: 600, margin: 0, flexShrink: 0 }}>
                  {acefType === 'Private' ? 'PHEI' : acefType}
                </Tag>
              )}
            </div>
            <AutoComplete
              ref={autocompleteRef}
              style={{ width: '100%' }}
              size="large"
              value={studentSearch}
              options={studentOptions}
              onSearch={handleStudentSearch}
              onSelect={handleSelectStudent}
              onFocus={() => handleStudentSearch('')}
              notFoundContent={studentsLoading ? 'Loading students...' : 'No students found'}
              placeholder="Search or scan ATM number..."
            />
          </div>

          <div style={{ padding: '16px 24px', background: '#fafafa', borderBottom: '1px solid #f0f0f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text strong style={{ margin: 0 }}>Selected ({selectedStudents.length})</Text>
            {selectedStudents.length > 1 && (
              <Button size="small" type="text" onClick={toggleSort} icon={sortAsc ? <SortAscendingOutlined /> : <SortDescendingOutlined />}>
                {sortAsc ? 'A-Z' : 'Z-A'}
              </Button>
            )}
          </div>

          <div style={{ flex: 1, overflowY: 'auto', maxHeight: 'calc(100vh - 320px)', padding: '16px 24px', background: '#fcfcfc' }}>
            {selectedStudents.length === 0 ? (
              <Empty style={{ marginTop: 60 }} description="No students selected" image={Empty.PRESENTED_IMAGE_SIMPLE} />
            ) : (
              <Space direction="vertical" style={{ width: '100%' }} size={8}>
                {studentsWithVoucher.length > 0 && (
                  <Alert
                    type="warning"
                    showIcon
                    message="Existing voucher detected"
                    description={`${studentsWithVoucher.length} selected student(s) already have a voucher. Finalizing will overwrite the current voucher number.`}
                    style={{ marginBottom: 4 }}
                  />
                )}
                {selectedStudents.map((s, i) => {
                  const hasV = !!s.voucherTrackingNo;
                  return (
                    <div key={s.id} style={{
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                      padding: '10px 12px', background: hasV ? '#fffaf0' : '#fff',
                      border: hasV ? '1px solid #ffd591' : '1px solid #e8e8e8',
                      borderRadius: 6, boxShadow: '0 1px 2px rgba(0,0,0,0.01)'
                    }}>
                      <div style={{ flex: 1, minWidth: 0, marginRight: 8 }}>
                        <div style={{ display: 'flex', gap: 6, alignItems: 'baseline' }}>
                          <Text type="secondary" style={{ fontSize: 11, flexShrink: 0 }}>{i + 1}.</Text>
                          <Text strong style={{ fontSize: 13, lineHeight: 1.35 }}>{s.fullName}</Text>
                        </div>
                        <div style={{ paddingLeft: 18, marginTop: 2, display: 'flex', flexDirection: 'column', gap: 1 }}>
                          <Text type="secondary" style={{ fontSize: 11, lineHeight: 1.2 }}>{s.atmAccount || 'No ATM'}</Text>
                          {s.nta && <Text type="secondary" style={{ fontSize: 11, lineHeight: 1.2 }}>{isCoschoProgram(program) ? 'NTA' : 'SUB-ARO'}: {s.nta}</Text>}
                          {isAcefProgram(program) && s.institutionalType && <Text type="secondary" style={{ fontSize: 11, lineHeight: 1.2 }}>{s.institutionalType}</Text>}
                          {hasV && (
                            <Text style={{ fontSize: 11, lineHeight: 1.2, color: '#d46b08' }}>
                              Existing voucher: {s.voucherTrackingNo} (will be overwritten)
                            </Text>
                          )}
                        </div>
                      </div>
                      <Button type="text" danger size="small" icon={<CloseOutlined />} onClick={() => removeStudent(String(s.id))} />
                    </div>
                  )
                })}
              </Space>
            )}
          </div>
        </div>

        {/* RIGHT BAR: PREVIEW / HISTORY */}
        <div style={{ padding: '24px' }}>
          <Card 
            size="small"
            style={{ height: '100%', borderRadius: 8, boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}
            styles={{ body: { padding: '8px 24px 24px' } }}
          >
            <Tabs items={items} defaultActiveKey="1" tabBarExtraContent={generating ? <Text type="secondary" style={{ fontSize: 12 }}><SyncOutlined spin /> Syncing</Text> : null} />
          </Card>
        </div>

      </div>

      {/* ─── TEST: Preview All Blade Sheets (comment out when done) ─── */}
      {/*<AllSheetsPreview />*/}

    </div>
  )
}
/* ─── TEST COMPONENT: Preview all blade templates in one PDF ─── */
// function AllSheetsPreview() {
//   const [loading, setLoading] = useState(false)
//   const [url, setUrl] = useState('')
//
//   const loadPreview = async () => {
//     setLoading(true)
//     try {
//       const res = await fetch(`${API_BASE}/voucher/preview-all-sheets`)
//       if (!res.ok) throw new Error('Failed')
//       const blob = await res.blob()
//       setUrl(prev => { if (prev) URL.revokeObjectURL(prev); return URL.createObjectURL(blob) })
//     } catch { message.error('Failed to load sheets preview') }
//     setLoading(false)
//   }
//
//   useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [])
//
//   return (
//     <Card style={{ margin: 24 }} styles={{ body: { padding: 16 } }}>
//       <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
//         <Title level={5} style={{ margin: 0 }}>All Blade Templates Preview (Testing)</Title>
//         <Button onClick={loadPreview} loading={loading} icon={<EyeOutlined />}>
//           {url ? 'Reload' : 'Load All Sheets'}
//         </Button>
//       </div>
//       <Text type="secondary" style={{ display: 'block', marginBottom: 12, fontSize: 12 }}>
//         Each page is labeled with its .blade.php filename — TRACKING, ROUTING_SLIP, CHECKLIST_*, DV_*, ORS_*, Payroll
//       </Text>
//       {url ? (
//         <iframe
//           title="All Sheets Preview"
//           src={url + '#toolbar=0&navpanes=0'}
//           style={{ width: '100%', height: '80vh', border: '1px solid #e8e8e8', borderRadius: 8 }}
//         />
//       ) : (
//         <div style={{ height: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#fafafa', border: '2px dashed #d9d9d9', borderRadius: 8 }}>
//           <Text type="secondary">Click "Load All Sheets" to preview all blade templates</Text>
//         </div>
//       )}
//     </Card>
//   )
// }