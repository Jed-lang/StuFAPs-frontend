import { useState, useEffect, useMemo, useRef } from 'react'
import { API_BASE } from './config'

/**
 * Singleton cache — shared across all hook instances so data is only fetched once.
 * Each key maps to { data, promise } where promise is the in-flight fetch.
 */
const cache = {}

async function loadJson(url) {
  if (cache[url]?.data) return cache[url].data
  if (cache[url]?.promise) return cache[url].promise

  const promise = fetch(url)
    .then(r => { if (!r.ok) throw new Error(`Failed to load ${url}`); return r.json() })
    .then(data => { cache[url] = { data, promise: null }; return data })
    .catch(err => { cache[url] = null; throw err })

  cache[url] = { data: null, promise }
  return promise
}

// ─── Sorted, de-duped utility ──────────────────────────────────────────
const uniqSort = (arr) => [...new Set(arr)].filter(Boolean).sort((a, b) => a.localeCompare(b))

// Normalize UII by stripping leading zeros so '04245' and '4245' match
const normalizeUii = (uii) => String(uii || '').trim().replace(/^0+/, '') || '0'

// ─── Hook ──────────────────────────────────────────────────────────────
export function useReferenceData(editMode) {
  const [heiRaw, setHeiRaw] = useState(null)
  const [priorityRaw, setPriorityRaw] = useState(null)
  const [provincesRaw, setProvincesRaw] = useState(null)
  const loaded = useRef(false)

  // Programs cache: uii → array of program entries (fetched on demand)
  const programsCache = useRef(new Map())
  const [programsCacheVersion, setProgramsCacheVersion] = useState(0)

  // Only fetch when edit mode is activated for the first time
  useEffect(() => {
    if (!editMode || loaded.current) return
    loaded.current = true

    Promise.all([
      loadJson(`${API_BASE}/reference/hei`).then(setHeiRaw).catch(() => {}),
      loadJson(`${API_BASE}/reference/priority-codes`).then(setPriorityRaw).catch(() => {}),
      loadJson(`${API_BASE}/reference/provinces`).then(setProvincesRaw).catch(() => {}),
    ])
  }, [editMode])

  // ── HEI institutions (already sorted by backend) ──
  const institutions = useMemo(() => {
    if (!heiRaw) return []
    return heiRaw
      .map(h => ({
        uii: normalizeUii(h.uii),
        name: (h.name || '').trim(),
      }))
      .filter(h => h.name)
  }, [heiRaw])

  // Map UII → institution name for quick lookup
  const heiByUii = useMemo(() => {
    const m = new Map()
    institutions.forEach(h => m.set(normalizeUii(h.uii), h))
    return m
  }, [institutions])

  // ── Fetch programs for a UII (on demand, cached) ──
  const fetchProgramsForUii = async (uii) => {
    if (!uii) return []
    const normalized = normalizeUii(uii)
    if (programsCache.current.has(normalized)) return programsCache.current.get(normalized)

    try {
      const data = await loadJson(`${API_BASE}/reference/programs?uii=${encodeURIComponent(uii)}`)
      programsCache.current.set(normalized, data || [])
      setProgramsCacheVersion(v => v + 1)
      return data || []
    } catch {
      return []
    }
  }

  // Get programs for a given UII (synchronous from cache, returns empty if not yet loaded)
  const getProgramsForUii = (uii) => {
    if (!uii) return []
    const normalized = normalizeUii(uii)
    const cached = programsCache.current.get(normalized)
    if (cached) {
      // Unique program names, sorted
      const seen = new Set()
      return cached
        .filter(e => { if (!e.program || seen.has(e.program)) return false; seen.add(e.program); return true })
        .sort((a, b) => a.program.localeCompare(b.program))
    }
    // Trigger async fetch
    fetchProgramsForUii(uii)
    return []
  }

  // Get majors for a given UII + program (alphabetical)
  const getMajorsForProgram = (uii, program) => {
    if (!uii || !program) return []
    const normalized = normalizeUii(uii)
    const cached = programsCache.current.get(normalized) || []
    const entries = cached
      .filter(e => e.program === program && e.major && e.major !== '-' && e.major !== '')
    return uniqSort(entries.map(e => e.major))
  }

  // Get the full program entry (authority info etc.)
  const getProgramEntry = (uii, program, major) => {
    if (!uii || !program) return null
    const normalized = normalizeUii(uii)
    const entries = programsCache.current.get(normalized) || []
    // Try exact match with major first
    if (major && major !== '-') {
      const match = entries.find(e => e.program === program && e.major === major)
      if (match) return match
    }
    // Fall back to just program match
    return entries.find(e => e.program === program) || null
  }

  // ── Priority code data ──
  const priorityByProgram = useMemo(() => {
    if (!priorityRaw) return new Map()
    const m = new Map()
    priorityRaw.forEach(p => {
      const name = (p.program_name || '').trim()
      if (!name) return
      if (!m.has(name)) {
        m.set(name, {
          code: (p.code || '').trim(),
          psced: (p.psced || '').trim(),
          discipline: (p.program_discipline || '').trim(),
        })
      }
    })
    return m
  }, [priorityRaw])

  const getPriorityInfo = (programName) => {
    return priorityByProgram.get(programName) || null
  }

  // ── PSGC hierarchy (provinces loaded at init, rest on demand) ──
  const getProvinces = () => {
    if (!provincesRaw) return []
    return provincesRaw
  }

  const municipalitiesCache = useRef(new Map())
  const [munCacheVersion, setMunCacheVersion] = useState(0)

  const getMunicipalities = (provincePsgc) => {
    if (!provincePsgc) return []
    const key = String(provincePsgc).slice(0, 3)
    const cached = municipalitiesCache.current.get(key)
    if (cached) return cached

    // Trigger async fetch
    loadJson(`${API_BASE}/reference/municipalities?province_psgc=${encodeURIComponent(provincePsgc)}`)
      .then(data => {
        municipalitiesCache.current.set(key, data || [])
        setMunCacheVersion(v => v + 1)
      })
      .catch(() => {})
    return []
  }

  const barangaysCache = useRef(new Map())
  const [brgyCacheVersion, setBrgyCacheVersion] = useState(0)

  const getBarangays = (municipalityPsgc) => {
    if (!municipalityPsgc) return []
    const key = String(municipalityPsgc).slice(0, 6)
    const cached = barangaysCache.current.get(key)
    if (cached) return cached

    // Trigger async fetch
    loadJson(`${API_BASE}/reference/barangays?municipality_psgc=${encodeURIComponent(municipalityPsgc)}`)
      .then(data => {
        barangaysCache.current.set(key, data || [])
        setBrgyCacheVersion(v => v + 1)
      })
      .catch(() => {})
    return []
  }

  // ── ZIP codes (on demand) ──
  const zipCache = useRef(new Map())

  const getZipCode = (province, municipality) => {
    if (!province || !municipality) return null
    const key = `${province.trim().toLowerCase()}|${municipality.trim().toLowerCase()}`
    const cached = zipCache.current.get(key)
    if (cached !== undefined) return cached

    // Trigger async fetch
    fetch(`${API_BASE}/reference/zip-code?province=${encodeURIComponent(province)}&municipality=${encodeURIComponent(municipality)}`)
      .then(r => r.json())
      .then(data => {
        zipCache.current.set(key, data.zip_code || null)
      })
      .catch(() => {
        zipCache.current.set(key, null)
      })
    return null
  }

  return {
    // Loading state
    isLoaded: !!(heiRaw && priorityRaw && provincesRaw),
    // Institutions
    institutions,
    heiByUii,
    // Programs
    fetchProgramsForUii,
    getProgramsForUii,
    getMajorsForProgram,
    getProgramEntry,
    // Priority
    getPriorityInfo,
    // Location
    getProvinces,
    getMunicipalities,
    getBarangays,
    // ZIP
    getZipCode,
  }
}
