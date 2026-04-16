import { Typography, Table, Input, InputNumber, DatePicker, Button, message, Tag, Switch, Space, Select, Card, Empty, Divider, Tooltip, Progress, Row, Col } from 'antd'
import { SaveOutlined, SearchOutlined, CheckCircleOutlined, WarningOutlined, ClearOutlined, FilterOutlined, EditOutlined, UndoOutlined, WalletOutlined } from '@ant-design/icons'
import { useEffect, useState, useCallback, useMemo, useRef, memo } from 'react'
import { API_BASE } from '../lib/config'
import dayjs from 'dayjs'
import { formatForApi } from '../lib/dateUtils'
import { useRealtime } from '../lib/useRealtime'

const { Title, Text } = Typography

// ── Debounced text input — syncs on blur / Enter ──
const EditableInput = memo(function EditableInput({ value, onFieldChange, recordId, field, placeholder, disabled }) {
  const [local, setLocal] = useState(value || '')
  const valueRef = useRef(value)

  useEffect(() => {
    valueRef.current = value
    setLocal(value || '')
  }, [value])

  const commit = () => {
    if (local !== (valueRef.current || '')) onFieldChange(recordId, field, local)
  }

  return (
    <Input
      size="small"
      value={local}
      placeholder={placeholder}
      onChange={(e) => setLocal(e.target.value)}
      onBlur={commit}
      onPressEnter={commit}
      style={{ fontSize: 13 }}
      disabled={disabled}
    />
  )
})

// ── DatePicker wrapper — commits immediately ──
const EditableDatePicker = memo(function EditableDatePicker({ value, onFieldChange, recordId, field, disabled }) {
  return (
    <DatePicker
      size="small"
      value={value ? dayjs(value) : null}
      onChange={(date) => onFieldChange(recordId, field, date ? date.format('YYYY-MM-DD') : null)}
      style={{ width: '100%', fontSize: 13 }}
      format="MM-DD-YYYY"
      placeholder="Pick date"
      disabled={disabled}
    />
  )
})

// ── Search input — local state, commits via callback ──
const SearchInput = memo(function SearchInput({ onSearch, disabled }) {
  const [local, setLocal] = useState('')
  return (
    <>
      <Input
        placeholder="Search name or award no."
        prefix={<SearchOutlined style={{ color: '#bfbfbf' }} />}
        value={local}
        onChange={(e) => setLocal(e.target.value)}
        onPressEnter={() => onSearch(local)}
        style={{ width: 220 }}
        allowClear
        disabled={disabled}
      />
      <Button onClick={() => onSearch(local)} disabled={disabled}>Search</Button>
    </>
  )
})

export default function DataQualityCashier({ readOnly = false }) {
  const [data, setData] = useState([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [showMissingOnly, setShowMissingOnly] = useState(true)
  const [editedRows, setEditedRows] = useState({})
  const [pagination, setPagination] = useState({ current: 1, pageSize: 10, total: 0 })
  const [hasQueried, setHasQueried] = useState(false)
  const [selectedRowKeys, setSelectedRowKeys] = useState([])
  const [bulkLddap, setBulkLddap] = useState('')
  const [bulkDate, setBulkDate] = useState(null)
  const [undoStack, setUndoStack] = useState([])
  const [autoFillDate, setAutoFillDate] = useState(true)
  const [dqStats, setDqStats] = useState({ total: 0, incomplete: 0, complete: 0 })

  // Fetch data quality stats
  useEffect(() => {
    const fetchStats = async () => {
      try {
        const res = await fetch(`${API_BASE}/dashboard/stats`)
        if (res.ok) {
          const d = await res.json()
          if (d.data_quality?.cashier) setDqStats(d.data_quality.cashier)
        }
      } catch (err) {
        console.error('Failed to fetch data quality stats:', err)
      }
    }
    fetchStats()
  }, [])

  // Filters
  const [filterOptions, setFilterOptions] = useState({ academic_years: [], semesters: [], scholarship_programs: [] })
  const [academicYear, setAcademicYear] = useState(null)
  const [semester, setSemester] = useState(null)
  const [scholarshipProgram, setScholarshipProgram] = useState(null)
  const [voucherNo, setVoucherNo] = useState('')

  const filtersReady = academicYear && semester && scholarshipProgram

  const dataRef = useRef(data)
  dataRef.current = data
  const editedRef = useRef(editedRows)
  editedRef.current = editedRows
  const searchRef = useRef('')
  const autoFillDateRef = useRef(true)
  autoFillDateRef.current = autoFillDate
  const paginationRef = useRef(pagination)
  paginationRef.current = pagination

  // Fetch filter options once
  useEffect(() => {
    const fetchFilterOptions = async () => {
      try {
        const res = await fetch(`${API_BASE}/disbursements/cashier/filter-options`)
        if (res.ok) setFilterOptions(await res.json())
      } catch (err) {
        console.error('Failed to fetch filter options:', err)
      }
    }
    fetchFilterOptions()
  }, [])

  const fetchData = useCallback(async (page = 1, perPage = null, silent) => {
    if (!filtersReady) return
    if (!silent) setLoading(true)
    setHasQueried(true)
    try {
      const ps = perPage || pagination.pageSize
      const params = new URLSearchParams({
        page,
        per_page: ps,
        filter: showMissingOnly ? 'missing' : 'all',
        academic_year: academicYear,
        semester: semester,
        scholarship_program: scholarshipProgram,
      })
      if (searchRef.current) params.append('search', searchRef.current)
      if (voucherNo) params.append('voucher_no', voucherNo)

      const res = await fetch(`${API_BASE}/disbursements/cashier?${params}`)
      if (!res.ok) throw new Error('Failed to fetch')
      const json = await res.json()

      setData(json.data || [])
      setPagination(prev => ({ ...prev, current: json.current_page || page, total: json.total || 0 }))
    } catch (err) {
      console.error(err)
      message.error('Failed to load cashier data')
    } finally {
      if (!silent) setLoading(false)
    }
  }, [showMissingOnly, pagination.pageSize, academicYear, semester, scholarshipProgram, voucherNo])

  // Auto-fetch when all 3 required filters are set
  useEffect(() => {
    if (filtersReady) {
      setEditedRows({})
      fetchData(1)
    } else {
      setData([])
      setHasQueried(false)
      setPagination(prev => ({ ...prev, current: 1, total: 0 }))
    }
  }, [academicYear, semester, scholarshipProgram, showMissingOnly])

  useRealtime(['Disbursement', 'Student'], (silent) => { if (filtersReady) fetchData(undefined, undefined, silent) })

  const handleSearch = useCallback((value) => {
    if (value !== undefined) searchRef.current = value
    if (filtersReady) fetchData(1)
  }, [fetchData, filtersReady])

  // Stable field-change callback via refs
  const handleFieldChange = useCallback((disbursementId, field, value) => {
    setEditedRows(prev => {
      const existing = prev[disbursementId] || {}

      // Auto-fill today's date when lddap_no is entered & date is still empty
      if (field === 'lddap_no' && value && autoFillDateRef.current) {
        const record = dataRef.current.find(r => r.id === disbursementId)
        const hasDate = existing.disbursement_date || record?.disbursement_date
        if (!hasDate) {
          return {
            ...prev,
            [disbursementId]: {
              ...existing,
              lddap_no: value,
              disbursement_date: formatForApi(dayjs()),
            },
          }
        }
      }

      return {
        ...prev,
        [disbursementId]: { ...existing, [field]: value },
      }
    })
  }, [])

  const handleSaveAll = useCallback(async () => {
    const ids = Object.keys(editedRef.current)
    if (ids.length === 0) return message.info('No changes to save')

    setSaving(true)
    try {
      const updates = ids.map(id => {
        const isVirtual = String(id).startsWith('v_')
        return {
          id: isVirtual ? id : Number(id),
          ...editedRef.current[id],
          ...(isVirtual ? { academic_year: academicYear, semester: semester } : {})
        }
      })
      const token = localStorage.getItem('auth_token')
      const res = await fetch(`${API_BASE}/disbursements/cashier/bulk-update`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(token ? { 'Authorization': `Bearer ${token}` } : {}) },
        body: JSON.stringify({ updates }),
      })
      if (!res.ok) throw new Error('Failed to save')
      const json = await res.json()
      message.success(json.message || 'Saved successfully')
      setEditedRows({})
      fetchData(pagination.current)
    } catch (err) {
      console.error(err)
      message.error('Failed to save changes')
    } finally {
      setSaving(false)
    }
  }, [fetchData, pagination.current, academicYear, semester])

  const handleClearFilters = useCallback(() => {
    searchRef.current = ''
    setAcademicYear(null)
    setSemester(null)
    setScholarshipProgram(null)
    setShowMissingOnly(true)
    setSelectedRowKeys([])
    setBulkLddap('')
    setBulkDate(null)
    setData([])
    setHasQueried(false)
    setEditedRows({})
  }, [])

  const handleApplyBulk = useCallback(() => {
    if (selectedRowKeys.length === 0) return message.info('Select at least one row')
    if (!bulkLddap && !bulkDate) return message.info('Enter at least one value to apply')

    // Save current state for undo
    setUndoStack(prev => [...prev, editedRef.current])

    setEditedRows(prev => {
      const next = { ...prev }
      selectedRowKeys.forEach(id => {
        const existing = next[id] || {}
        const updates = { ...existing }
        if (bulkLddap) updates.lddap_no = bulkLddap
        if (bulkDate) updates.disbursement_date = formatForApi(bulkDate)
        else if (bulkLddap && autoFillDateRef.current) {
          const record = dataRef.current.find(r => r.id === id)
          if (!existing.disbursement_date && !record?.disbursement_date) {
            updates.disbursement_date = formatForApi(dayjs())
          }
        }
        next[id] = updates
      })
      return next
    })

    const parts = []
    if (bulkLddap) parts.push('LDDAP no.')
    if (bulkDate) parts.push('date')
    message.success(`Applied ${parts.join(' & ')} to ${selectedRowKeys.length} record${selectedRowKeys.length !== 1 ? 's' : ''}`)
  }, [bulkLddap, bulkDate, selectedRowKeys])

  const handleUndo = useCallback(() => {
    setUndoStack(prev => {
      if (prev.length === 0) return prev
      const next = [...prev]
      const last = next.pop()
      setEditedRows(last)
      message.info('Last action undone')
      return next
    })
  }, [])

  // ── Columns ──
  const columns = useMemo(() => [
    {
      title: '#',
      width: 50,
      fixed: 'left',
      render: (_, __, index) => {
        const offset = ((paginationRef.current.current || 1) - 1) * (paginationRef.current.pageSize || 10)
        return <Text style={{ fontSize: 12, color: '#8c8c8c' }}>{offset + index + 1}</Text>
      },
    },
    {
      title: 'Full Name',
      key: 'full_name',
      width: 250,
      fixed: 'left',
      render: (_, record) => {
        const s = record.student || {}
        const name = s.surname
          ? `${s.surname}, ${s.first_name || ''}${s.middle_name ? ' ' + s.middle_name : ''}${s.extension ? ' ' + s.extension : ''}`
          : '—'
        return <Text strong style={{ fontSize: 13 }}>{name}</Text>
      },
    },
    {
      title: 'Voucher No.',
      dataIndex: 'voucher_no',
      width: 140,
      render: (val) => <Text style={{ fontSize: 13, color: '#595959' }}>{val || <span style={{ color: '#d9d9d9' }}>—</span>}</Text>,
    },
    {
      title: 'Voucher Date',
      dataIndex: 'voucher_date',
      width: 130,
      render: (val) => <Text style={{ fontSize: 13, color: '#595959' }}>{val || <span style={{ color: '#d9d9d9' }}>—</span>}</Text>,
    },
    {
      title: 'Account/Check No.',
      dataIndex: 'account_check_no',
      width: 150,
      render: (val) => <Text style={{ fontSize: 13, color: '#595959' }}>{val || <span style={{ color: '#d9d9d9' }}>—</span>}</Text>,
    },
    {
      title: 'Amount',
      key: 'amount',
      width: 150,
      render: (_, record) => (
        <Text style={{ fontSize: 13 }}>{record.amount != null ? `₱${Number(record.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}` : '—'}</Text>
      ),
    },
    {
      title: 'LDDAP No.',
      key: 'lddap_no',
      width: 160,
      render: (_, record) => {
        if (readOnly) return <Text style={{ fontSize: 13 }}>{record.lddap_no || '—'}</Text>
        const locked = !record.voucher_no || !record.account_check_no
        return (
          <EditableInput
            value={record.lddap_no}
            placeholder={locked ? 'Needs voucher & acct' : 'Enter LDDAP no.'}
            onFieldChange={handleFieldChange}
            recordId={record.id}
            field="lddap_no"
            disabled={locked}
          />
        )
      },
    },
    {
      title: 'Disbursement Date',
      key: 'disbursement_date',
      width: 170,
      render: (_, record) => {
        if (readOnly) return <Text style={{ fontSize: 13 }}>{record.disbursement_date || '—'}</Text>
        const locked = !record.voucher_no || !record.account_check_no
        return (
          <EditableDatePicker
            value={record.disbursement_date}
            onFieldChange={handleFieldChange}
            recordId={record.id}
            field="disbursement_date"
            disabled={locked}
          />
        )
      },
    },
    {
      title: 'Status',
      key: 'cashier_status',
      width: 100,
      align: 'center',
      render: (_, record) => {
        const a = record.amount != null && Number(record.amount) > 0
        const l = record.lddap_no
        const d = record.disbursement_date
        const complete = a && l && d
        return complete
          ? <Tag color="green" icon={<CheckCircleOutlined />}>Done</Tag>
          : <Tag color="orange" icon={<WarningOutlined />}>Pending</Tag>
      },
    },
  ], [handleFieldChange, readOnly])

  // Merge edits onto data so table reflects pending changes
  const mergedData = useMemo(() => {
    if (Object.keys(editedRows).length === 0) return data
    return data.map(row => {
      const edits = editedRows[row.id]
      if (!edits) return row
      return { ...row, ...edits }
    })
  }, [data, editedRows])

  const editCount = useMemo(() => Object.keys(editedRows).length, [editedRows])
  const rowClassName = useCallback((record) => editedRef.current[record.id] ? 'ant-table-row-edited' : '', [])
  const cashierCheckboxProps = useCallback((record) => ({ disabled: !record.voucher_no || !record.account_check_no }), [])

  return (
    <div style={{ background: '#fafbfc', minHeight: '100vh', margin: -24 }}>
      {/* Header */}
      <div style={{ padding: '24px 24px 16px', background: '#fff', borderBottom: '1px solid #e8eaed' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
          <div>
            <Title level={2} style={{ margin: 0, color: '#1a1a1a', fontWeight: 600 }}>
              Cashier — Disbursement Entry
            </Title>
            <Text style={{ color: '#6b7280', fontSize: 14 }}>
              Select Academic Year, Semester, and Scholarship Program to begin
            </Text>
          </div>
          {!readOnly && filtersReady && editCount > 0 && (
            <Button
              type="primary"
              icon={<SaveOutlined />}
              onClick={handleSaveAll}
              loading={saving}
              size="large"
            >
              Save Changes ({editCount})
            </Button>
          )}
        </div>

        {/* Progress Bar */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
            <div style={{ width: 32, height: 32, borderRadius: 8, background: '#0891b212', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <WalletOutlined style={{ fontSize: 16, color: '#0891b2' }} />
            </div>
            <Text strong style={{ fontSize: 14 }}>Completion Progress</Text>
          </div>
          <Progress percent={dqStats.total > 0 ? Math.round((dqStats.complete / dqStats.total) * 100) : 0} strokeColor="#0891b2" trailColor="#f0f0f0" />
          <Row gutter={16} style={{ marginTop: 8 }}>
            <Col span={8}>
              <Text style={{ color: '#8c8c8c', fontSize: 12, display: 'block' }}>Total</Text>
              <Text strong style={{ fontSize: 16 }}>{dqStats.total.toLocaleString()}</Text>
            </Col>
            <Col span={8}>
              <Text style={{ color: '#8c8c8c', fontSize: 12, display: 'block' }}>Complete</Text>
              <Text strong style={{ fontSize: 16, color: '#16a34a' }}>{dqStats.complete.toLocaleString()}</Text>
            </Col>
            <Col span={8}>
              <Text style={{ color: '#8c8c8c', fontSize: 12, display: 'block' }}>Incomplete</Text>
              <Text strong style={{ fontSize: 16, color: '#d4380d' }}>{dqStats.incomplete.toLocaleString()}</Text>
            </Col>
          </Row>
        </div>

        {/* Required Filters */}
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          <Select
            placeholder="Academic Year *"
            value={academicYear}
            onChange={setAcademicYear}
            allowClear
            style={{ width: 170 }}
            options={filterOptions.academic_years.map(v => ({ label: v, value: v }))}
          />
          <Select
            placeholder="Semester *"
            value={semester}
            onChange={setSemester}
            allowClear
            style={{ width: 150 }}
            options={filterOptions.semesters.map(v => ({ label: v, value: v }))}
          />
          <Select
            placeholder="Scholarship Program *"
            value={scholarshipProgram}
            onChange={setScholarshipProgram}
            allowClear
            showSearch
            optionFilterProp="label"
            style={{ width: 260 }}
            options={filterOptions.scholarship_programs.map(v => ({ label: v, value: v }))}
          />

          <Input
            placeholder="Voucher No."
            value={voucherNo}
            onChange={(e) => setVoucherNo(e.target.value)}
            onPressEnter={() => fetchData(1)}
            style={{ width: 180 }}
            allowClear
          />

          <Divider type="vertical" style={{ height: 28 }} />

          <SearchInput onSearch={handleSearch} disabled={!filtersReady} />

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Text style={{ fontSize: 13, color: '#6b7280' }}>Missing only</Text>
            <Switch checked={showMissingOnly} onChange={setShowMissingOnly} size="small" />
          </div>
          {!readOnly && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Text style={{ fontSize: 13, color: '#6b7280' }}>Auto-fill date</Text>
              <Switch checked={autoFillDate} onChange={setAutoFillDate} size="small" />
            </div>
          )}

          {(academicYear || semester || scholarshipProgram) && (
            <Button icon={<ClearOutlined />} size="small" onClick={handleClearFilters} type="text" danger>
              Reset
            </Button>
          )}
        </div>
      </div>

      {/* Context Banner */}
      {filtersReady && (
        <div style={{ padding: '10px 24px', background: '#f0f5ff', borderBottom: '1px solid #d6e4ff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Space split={<Divider type="vertical" />}>
            <Text style={{ fontSize: 13 }}><Text strong>AY:</Text> {academicYear}</Text>
            <Text style={{ fontSize: 13 }}><Text strong>Semester:</Text> {semester}</Text>
            <Text style={{ fontSize: 13 }}><Text strong>Program:</Text> {scholarshipProgram}</Text>
          </Space>
          <div>
            <Text style={{ fontSize: 13, color: '#8c8c8c' }}>
              {pagination.total} record{pagination.total !== 1 ? 's' : ''}
              {!readOnly && editCount > 0 && <span style={{ color: '#1677ff', marginLeft: 12, fontWeight: 500 }}>{editCount} unsaved</span>}
            </Text>
            {!readOnly && undoStack.length > 0 && (
              <Button
                size="small"
                icon={<UndoOutlined />}
                onClick={handleUndo}
                style={{ marginLeft: 8 }}
              >
                Undo
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Read-only Banner */}
      {readOnly && filtersReady && (
        <div style={{ padding: '8px 24px', background: '#fff7e6', borderBottom: '1px solid #ffd591', textAlign: 'center' }}>
          <Text style={{ fontSize: 13, color: '#d46b08' }}>You have view-only access to this section. Editing is disabled.</Text>
        </div>
      )}

      {/* Bulk Actions Bar */}
      {!readOnly && filtersReady && selectedRowKeys.length > 0 && (
        <div style={{ padding: '10px 24px', background: '#fffbe6', borderBottom: '1px solid #ffe58f', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <EditOutlined style={{ color: '#d48806', fontSize: 14 }} />
          <Text strong style={{ fontSize: 13, color: '#d48806' }}>{selectedRowKeys.length} selected</Text>
          <Divider type="vertical" style={{ height: 20 }} />
          <Input
            size="small"
            placeholder="LDDAP No."
            value={bulkLddap}
            onChange={(e) => setBulkLddap(e.target.value)}
            style={{ width: 150 }}
          />
          <DatePicker
            size="small"
            value={bulkDate}
            onChange={(date) => setBulkDate(date)}
            format="MM-DD-YYYY"
            placeholder="Disbursement Date"
            style={{ width: 155 }}
          />
          <Button
            size="small"
            type="primary"
            onClick={handleApplyBulk}
            disabled={!bulkLddap && !bulkDate}
          >
            Apply to Selected
          </Button>
          <Button
            size="small"
            type="text"
            onClick={() => setSelectedRowKeys([])}
          >
            Clear Selection
          </Button>
        </div>
      )}

      {/* Content */}
      <div style={{ padding: '16px 24px' }}>
        {!filtersReady ? (
          <Card style={{ borderRadius: 12, textAlign: 'center', padding: '60px 0' }}>
            <FilterOutlined style={{ fontSize: 48, color: '#d9d9d9', marginBottom: 16 }} />
            <Title level={4} style={{ color: '#8c8c8c', fontWeight: 400, margin: 0 }}>
              Select all three filters to load records
            </Title>
            <Text style={{ color: '#bfbfbf', fontSize: 14 }}>
              Academic Year, Semester, and Scholarship Program are required
            </Text>
          </Card>
        ) : (
          <Table
            dataSource={mergedData}
            columns={columns}
            rowKey="id"
            loading={loading}
            rowSelection={readOnly ? undefined : {
              selectedRowKeys,
              onChange: setSelectedRowKeys,
              columnWidth: 40,
              getCheckboxProps: cashierCheckboxProps,
            }}
            pagination={{
              current: pagination.current,
              pageSize: pagination.pageSize,
              total: pagination.total,
              showSizeChanger: true,
              size: 'small',
              showTotal: (total, range) => `${range[0]}-${range[1]} of ${total}`,
              onChange: (page, pageSize) => {
                setPagination(prev => ({ ...prev, current: page, pageSize }))
                fetchData(page, pageSize)
              },
              onShowSizeChange: (_, size) => {
                setPagination(prev => ({ ...prev, pageSize: size, current: 1 }))
                fetchData(1, size)
              },
            }}
            scroll={{ x: 1500 }}
            size="small"
            bordered
            style={{ background: '#fff', borderRadius: 8 }}
            rowClassName={rowClassName}
            locale={{ emptyText: hasQueried ? <Empty description="No disbursement records found for this selection" /> : undefined }}
          />
        )}
      </div>
    </div>
  )
}
