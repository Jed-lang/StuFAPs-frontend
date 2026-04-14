import { useEffect, useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { Card, Tag, Typography, Space, Select, Row, Col } from 'antd'
import { API_BASE } from '../lib/config'
import {
  ContactsOutlined,
  TeamOutlined,
  FilterOutlined,
  UserOutlined,
  FileAddOutlined,
  ProjectOutlined,
  FundOutlined,
  FundProjectionScreenOutlined,
  StopOutlined,
  FileProtectOutlined,
  FormOutlined,
  ReadOutlined,
  WarningOutlined,
  ReconciliationOutlined,
  DollarOutlined,
  AuditOutlined,
  InteractionOutlined,
  ProfileOutlined,
  FileSearchOutlined,
  UserSwitchOutlined,
  RightOutlined,
  InfoCircleOutlined
} from '@ant-design/icons'
const { Text, Title } = Typography
const { Option } = Select
import { Progress } from 'antd'
import { useRealtime } from '../lib/useRealtime'

export function meta() {
  return [
    { title: 'CHED Scholarship for Future Statisticians (Estatistikolar) | StuFAPs' },
    { name: 'description', content: 'Manage Estatistikolar records' },
  ]
}

function StatsCards({ financialAssistances = [], semester }) {
  const semShort = { First: '1st Sem', Second: '2nd Sem' }[semester] || semester

  const totals = {
    totalSlots: financialAssistances.reduce((sum, p) => sum + (Number(p?.total_slot) || 0), 0),
    totalFilled: financialAssistances.reduce((sum, p) => sum + (Number(p?.total_students) || 0), 0),
    totalUnfilled: financialAssistances.reduce((sum, p) => sum + (Number(p?.unfilled_slot) || 0), 0),
  }

  const exceeded = totals.totalFilled > totals.totalSlots && totals.totalSlots > 0

  const statsConfig = [
    {
      title: 'Cumulative Slots',
      value: totals.totalSlots,
      icon: <ContactsOutlined />,
      color: '#1890ff',
      bgColor: '#e6f7ff',
    },
    {
      title: `Disbursed (${semShort})`,
      value: totals.totalFilled,
      icon: exceeded ? <WarningOutlined /> : <TeamOutlined />,
      color: exceeded ? '#ff4d4f' : '#52c41a',
      bgColor: exceeded ? '#fff2f0' : '#f6ffed',
      percentage: ((totals.totalFilled / (totals.totalSlots || 1)) * 100).toFixed(1),
    },
    {
      title: `Not Yet Disbursed (${semShort})`,
      value: totals.totalUnfilled,
      icon: <UserOutlined />,
      color: '#faad14',
      bgColor: '#fffbe6',
      percentage: ((totals.totalUnfilled / (totals.totalSlots || 1)) * 100).toFixed(1),
    },
  ]

  return (
    <>
      {exceeded && (
        <div style={{
          background: '#fff2f0', border: '1px solid #ffccc7', borderRadius: 8,
          padding: '8px 16px', display: 'flex', alignItems: 'center', gap: 8,
          marginBottom: 12,
        }}>
          <WarningOutlined style={{ color: '#ff4d4f', fontSize: 14 }} />
          <Text style={{ color: '#cf1322', fontSize: 13 }}>
            <strong>Slots Exceeded</strong> — Disbursed students exceed available slots
          </Text>
        </div>
      )}
      <div style={{ display: 'flex', gap: 12, marginBottom: 16 }}>
        {statsConfig.map((stat, index) => (
          <Card
            key={index}
            style={{
              flex: 1,
              minWidth: 0,
              borderRadius: 12,
              border: 'none',
              boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
            }}
            bodyStyle={{
              padding: 16,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div style={{ overflow: 'hidden', flex: 1 }}>
              <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>
                {stat.title}
              </Text>
              <Text strong style={{ fontSize: 20, color: stat.color, lineHeight: 1.1, display: 'block' }}>
                {stat.value.toLocaleString()}
              </Text>
              {stat.percentage && (
                <>
                  <Progress percent={parseFloat(stat.percentage)}
                    showInfo={false}
                    strokeColor={stat.color}
                    style={{ marginBottom: 8 }}
                  />
                  <Text style={{ fontSize: 12, color: stat.color }}>
                    {stat.percentage}% of total
                  </Text>
                </>
              )}
            </div>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 12,
                backgroundColor: stat.bgColor,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 20,
                color: stat.color,
                flexShrink: 0,
              }}
            >
              {stat.icon}
            </div>
          </Card>
        ))}
      </div>
    </>
  )
}

export default function FinancialAssistanceEstatistikolar() {
  const [financialAssistances, setFinancialAssistances] = useState([])
  const [expandedSUC, setExpandedSUC] = useState(null);
  const [expandedPrivate, setExpandedPrivate] = useState(null);
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const [programFilter, setProgramFilter] = useState('All')
  const [programs, setPrograms] = useState([])

  const [academicYearFilter, setAcademicYearFilter] = useState(null)
  const [semesterFilter, setSemesterFilter] = useState('First')
  const [academicYears, setAcademicYears] = useState([])

  const fetchData = useCallback((silent) => {
    if (!silent) setLoading(true)
    const semParam = `?semester=${encodeURIComponent(semesterFilter)}`
    fetch(`${API_BASE}/scholarship_program_records/estat-count${semParam}`)
      .then(res => {
        if (!res.ok) {
          throw new Error(`HTTP error! status: ${res.status}`)
        }
        return res.json()
      })
      .then(data => {
        const programsData = data.data || data
        setFinancialAssistances(Array.isArray(programsData) ? programsData : [])

        const uniqueYears = [
          ...new Set(
            programsData.map(p => p.academic_year || p.Academic_year).filter(Boolean)
          )
        ]

        const uniquePrograms = [
          ...new Set(
            programsData
              .map(p => p.scholarship_program_name)
              .filter(Boolean)
          )]

        setPrograms([...uniquePrograms.sort()])
        setAcademicYears([...uniqueYears.sort()])
      })
      .catch(err => {
        console.error('Fetch Error:', err)
        setError(err.message)
      })
      .finally(() => { if (!silent) setLoading(false) })
  }, [semesterFilter])

  useEffect(() => { fetchData() }, [fetchData])

  useRealtime('ScholarshipProgramRecord', fetchData)

  const sortedYears = [...academicYears].filter(y => y !== 'All').sort()

  useEffect(() => {
    if (sortedYears.length > 0 && !sortedYears.includes(academicYearFilter)) {
      setAcademicYearFilter(sortedYears[sortedYears.length - 1])
    }
  }, [sortedYears])

  const handleAcademicYearChange = value => {
    setAcademicYearFilter(value)
  }

  const handleProgramChange = value => {
    setProgramFilter(value)
  }

  if (loading) return <div className="p-8">Loading...</div>
  if (error) return <div className="p-8 text-red-600 bg-red-50 border border-red-300 rounded">Error: {error}</div>

  const allowedPrograms = [
    'FSSPESTAT',
    'HSSPESTAT'
  ];

  // Normalize: strip dashes/underscores/spaces then uppercase
  const normName = s => s?.toUpperCase().trim().replace(/[-_ ]/g, '') || ''

  const filteredestatistikolar = (() => {
    const allData = (Array.isArray(financialAssistances) ? financialAssistances : []).filter(p => {
      const programName = normName(p?.scholarship_program_name)
      if (!allowedPrograms.includes(programName)) return false
      if (programFilter && programFilter !== 'All') {
        if (programName !== normName(programFilter)) return false
      }
      return true
    })

    const targetYear = academicYearFilter

    if (targetYear) {
      const yearIdx = sortedYears.indexOf(targetYear)
      const yearsUpTo = yearIdx >= 0 ? sortedYears.slice(0, yearIdx + 1) : [targetYear]
      const recordsUpTo = allData.filter(p => {
        const ay = p.academic_year || p.Academic_year
        return ay !== 'All' && yearsUpTo.includes(ay)
      })
      const currentRecords = allData.filter(p => (p.academic_year || p.Academic_year) === targetYear)

      const cumSlots = {}
      for (const r of recordsUpTo) {
        const k = normName(r.scholarship_program_name)
        cumSlots[k] = (cumSlots[k] || 0) + (Number(r.total_slot) || 0)
      }

      const seen = new Set()
      const result = currentRecords.map(r => {
        const k = normName(r.scholarship_program_name)
        seen.add(k)
        const cs = cumSlots[k] || 0
        const filled = Number(r.total_students) || 0
        return { ...r, total_slot: cs, unfilled_slot: Math.max(0, cs - filled) }
      })

      for (const [k, slots] of Object.entries(cumSlots)) {
        if (!seen.has(k) && slots > 0) {
          const s = recordsUpTo.find(r => normName(r.scholarship_program_name) === k)
          if (s) result.push({ ...s, academic_year: targetYear, Academic_year: targetYear, total_slot: slots, total_students: 0, unfilled_slot: slots })
        }
      }

      return result
    }

    return allData.filter(p => (p.academic_year || p.Academic_year) === 'All')
  })()

  // Separate filters for FSSP-ESTAT and HSSP-ESTAT
  const filterByProgram = (data, programType) => {
    return (Array.isArray(data) ? data : []).filter(p => {
      const programName = normName(p?.scholarship_program_name);
      if (programType === 'FULL' && (programName === 'FSSPESTAT' || programName === 'FULLESTAT' || programName === 'FULLE' || programName === 'FULLESTATISTIKOLAR')) return true;
      if (programType === 'HALF' && (programName === 'HSSPESTAT' || programName === 'HALFESTAT' || programName === 'HALFE' || programName === 'HALFESTATISTIKOLAR')) return true;
      return false;
    });
  };

  const fullEstatData = filterByProgram(filteredestatistikolar, 'FULL');
  const halfEstatData = filterByProgram(filteredestatistikolar, 'HALF');

  return (
    <div style={{ background: '#fff', margin: -24, minHeight: 'calc(100vh - 72px)' }}>
      {/* Header */}
      <div style={{ padding: '24px', borderBottom: '1px solid #e8eaed' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <Title level={2} style={{ margin: 0, color: '#1a1a1a', fontWeight: 600 }}>Estatistikolar</Title>
            <Text style={{ color: '#6b7280', fontSize: 16 }}>CHED Scholarship for Future Statisticians</Text>
          </div>
          <Space size={12}>
            <FilterOutlined style={{ color: '#6b7280' }} />
            <Select
              value={academicYearFilter}
              size="middle"
              style={{ width: 200 }}
              onChange={handleAcademicYearChange}
              allowClear={false}
            >
              {[...sortedYears].reverse().map((year, i) => (
                <Option key={year} value={year}>{year}{i === 0 ? ' (Current)' : ''}</Option>
              ))}
            </Select>
            <Select
              value={semesterFilter}
              onChange={v => setSemesterFilter(v)}
              style={{ width: 160 }}
              allowClear={false}
            >
              <Option value="First">1st Semester</Option>
              <Option value="Second">2nd Semester</Option>
            </Select>
          </Space>
        </div>
      </div>

      <div style={{ padding: '24px', borderBottom: '1px solid #e8eaed' }}>
        <Text strong style={{ fontSize: 14, color: '#722ed1', display: 'block', marginBottom: 8 }}>Full ESTAT (Full Scholarship)</Text>
        <StatsCards financialAssistances={fullEstatData} semester={semesterFilter} />
        <Text strong style={{ fontSize: 14, color: '#eb2f96', display: 'block', marginBottom: 8 }}>Half ESTAT (Half Scholarship)</Text>
        <StatsCards financialAssistances={halfEstatData} semester={semesterFilter} />
      </div>

      <div style={{ padding: '12px 24px 0' }}>
        <Text style={{ color: '#6b7280', fontSize: 16 }}>
          The CHED Estatistikolar Program aims to address the shortage of statisticians in the
          Philippines by supporting qualified students in Statistics programs under
          CHED's mandate in RA 7722.
        </Text>
      </div>

      <div style={{ padding: '12px 24px 24px', borderBottom: '1px solid #e8eaed' }}>
        <Space size={12} align="start">
          <InfoCircleOutlined style={{ fontSize: 24, color: '#6b7280', marginTop: 6 }} />
          <Title level={2} style={{ margin: 0, color: '#1a1a1a', fontWeight: 600 }}>
            Overview
          </Title>
        </Space>
        <Text style={{ color: '#6b7280', fontSize: 16, display: 'block', marginTop: 8 }}>
          The CHED shall  provide a scholarship to qualified students who will or are enrolled in 1 Bachelor of Science (BS)
          in Statistics, BS in Applied Statistics, and programs identified by Philippine Statistics Authority (PSA),
          with Government Recognition (GR)
          or Certificate of Program Compliance (COPC)
          2 Private Higher Education Institutions (PHEIs)
          with GR or State Universities and Colleges (SUCs)
          or Local Universities and Colleges (LUCs)
          with Institutional Recognition (IR).
        </Text>
      </div>

      <div style={{ padding: '12px 24px 24px', borderBottom: '1px solid #e8eaed' }}>
        <Space size={12} align="start">
          <ProjectOutlined style={{ fontSize: 24, color: '#6b7280', marginTop: 6 }} />
          <Title level={2} style={{ margin: 0, color: '#1a1a1a', fontWeight: 600 }}>
            Scope and Coverage
          </Title>
        </Space>
        <Text style={{ color: '#6b7280', fontSize: 16, display: 'block', marginTop: 8 }}>
          Open to all Filipino college students, regardless of personal background or status.
          Extra ranking points are given to those belonging to special equity groups—including underprivileged or homeless citizens, PWDs, solo parents, senior citizens, and Indigenous Peoples, as well as first-generation college students.
        </Text>
      </div>

      <div style={{ padding: '12px 24px 24px', borderBottom: '1px solid #e8eaed' }}>
        <Space size={12} align="start">
          <FileProtectOutlined style={{ fontSize: 24, color: '#6b7280', marginTop: 6 }} />
          <Title level={2} style={{ margin: 0, color: '#1a1a1a', fontWeight: 600 }}>
            Application Process (Eligible Applicant)
          </Title>
        </Space>
        <Typography style={{ color: '#6b7280', fontSize: 16, marginTop: 8 }}>
          <ol className="list-decimal">
            <li><strong>Filipino citizen.</strong></li>
            <li>
              Graduate of a Senior High School in the Philippines with a minimum GWA of 85% or its equivalent.
            </li>
            <li>
              For second- to fourth-year college students, a minimum GWA of 80% or its equivalent.
            </li>
            <li>
              Combined annual gross income of parents or legal guardians should not exceed Five Hundred Thousand Pesos (Php500,000.00).
            </li>
          </ol>
        </Typography>
      </div>

      <div style={{ padding: '12px 24px 24px', borderBottom: '1px solid #e8eaed' }}>
        <Space size={12} align="start">
          <StopOutlined style={{ fontSize: 24, color: '#6b7280', marginTop: 6 }} />
          <Title level={2} style={{ margin: 0, color: '#1a1a1a', fontWeight: 600 }}>
            Ineligible Applicant
          </Title>
        </Space>
        <Typography style={{ color: '#6b7280', fontSize: 16, marginTop: 8 }}>
          <ol className="ist-decimal">
            <li><strong>Foreign students.</strong></li>
            <li>
              Applicants who will or are enrolled in priority programs but not granted government recognition or certification by CHED.
            </li>
            <li>Applicants who will or are enrolled in a non-priority program.</li>
            <li>Transferees and Shiftees with credited units as determined by admitting HEIs.</li>
            <li>
              An existing recipient of any nationally government-funded scholarships or grants including Tertiary Education Subsidy (TES) or Tulong Dunong Program (TDP).
              Grantees under the One-time Grants are exempted.
            </li>
            <li>Applicants who have completed an undergraduate degree program or are second course takers.</li>
            <li>
              Applicants who submitted tampered and/or falsified application documents, including documentary requirements.
            </li>
          </ol>
        </Typography>
      </div>

      {/* Financial Assistance Tables */}
      <div style={{ padding: '12px 24px 24px', borderBottom: '1px solid #e8eaed' }}>
        <Space size={12} align="start">
          <FundOutlined style={{ fontSize: 24, color: '#6b7280', marginTop: 6 }} />
          <Title level={2} style={{ margin: 0, color: '#1a1a1a', fontWeight: 600 }}>
            SUCs/LUCs
          </Title>
        </Space>
        <Card
          style={{
            borderRadius: 12,
            border: '1px solid #f0f2f5',
            boxShadow: '0 2px 8px rgba(0, 0, 0, 0.06)',
            marginTop: 8,
          }}
          title="Full-SSP"
        >
          <table style={{ width: '100%' }}>
            <thead style={{ backgroundColor: "#3366cc", color: '#FFF' }}>
              <tr>
                <th style={{ border: '1px solid #000', padding: '8px' }}>Item</th>
                <th style={{ border: '1px solid #000', padding: '8px' }}>Per Sem</th>
                <th style={{ border: '1px solid #000', padding: '8px' }}>Per AY</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style={{ border: '1px solid #000', padding: '8px' }}>TOSF</td>
                <td colSpan={2} style={{ border: '1px solid #000', padding: '8px', textAlign: 'center' }}>Free Higher Education (FHE)</td>
              </tr>
              <tr>
                <td style={{ border: '1px solid #000', padding: '8px' }}>Stipend (₱7,000 × 5 months)</td>
                <td style={{ border: '1px solid #000', padding: '8px', textAlign: 'center' }}>₱35,000.00</td>
                <td style={{ border: '1px solid #000', padding: '8px', textAlign: 'center' }}>₱70,000.00</td>
              </tr>
              <tr>
                <td style={{ border: '1px solid #000', padding: '8px' }}>Book/Connectivity Allowance</td>
                <td style={{ border: '1px solid #000', padding: '8px', textAlign: 'center' }}>₱5,000.00</td>
                <td style={{ border: '1px solid #000', padding: '8px', textAlign: 'center' }}>₱10,000.00</td>
              </tr>
            </tbody>
            <tfoot style={{ background: '#CED4DA', textAlign: 'center' }}>
              <tr>
                <td style={{ border: '1px solid #000', padding: '8px' }}>Total</td>
                <td style={{ border: '1px solid #000', padding: '8px', fontWeight: 'bold' }}>₱40,000.00</td>
                <td style={{ border: '1px solid #000', padding: '8px', fontWeight: 'bold' }}>₱80,000.00</td>
              </tr>
            </tfoot>
          </table>
        </Card>
      </div>

      <div style={{ padding: '12px 24px 24px', borderBottom: '1px solid #e8eaed' }}>
        <Space size={12} align="start">
          <FundProjectionScreenOutlined style={{ fontSize: 24, color: '#6b7280', marginTop: 6 }} />
          <Title level={2} style={{ margin: 0, color: '#1a1a1a', fontWeight: 600 }}>
            Private HEIs
          </Title>
        </Space>
        <Card
          style={{
            borderRadius: 12,
            border: '1px solid #f0f2f5',
            boxShadow: '0 2px 8px rgba(0, 0, 0, 0.06)',
            marginTop: 8,
          }}
          title="Full-PESFA"
        >
          <table style={{ width: '100%' }}>
            <thead style={{ backgroundColor: "#3366cc", color: '#FFF' }}>
              <tr>
                <th style={{ border: '1px solid #000', padding: '8px' }}>Item</th>
                <th style={{ border: '1px solid #000', padding: '8px' }}>Per Sem</th>
                <th style={{ border: '1px solid #000', padding: '8px' }}>Per AY</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style={{ border: '1px solid #000', padding: '8px' }}>TOSF</td>
                <td style={{ border: '1px solid #000', padding: '8px', textAlign: 'center' }}>₱20,000.00</td>
                <td style={{ border: '1px solid #000', padding: '8px', textAlign: 'center' }}>₱40,000.00</td>
              </tr>
              <tr>
                <td style={{ border: '1px solid #000', padding: '8px' }}>Stipend (₱7,000 × 5 months)</td>
                <td style={{ border: '1px solid #000', padding: '8px', textAlign: 'center' }}>₱35,000.00</td>
                <td style={{ border: '1px solid #000', padding: '8px', textAlign: 'center' }}>₱70,000.00</td>
              </tr>
              <tr>
                <td style={{ border: '1px solid #000', padding: '8px' }}>Book/Connectivity Allowance</td>
                <td style={{ border: '1px solid #000', padding: '8px', textAlign: 'center' }}>₱5,000.00</td>
                <td style={{ border: '1px solid #000', padding: '8px', textAlign: 'center' }}>₱10,000.00</td>
              </tr>
            </tbody>
            <tfoot style={{ background: '#CED4DA', textAlign: 'center' }}>
              <tr>
                <td style={{ border: '1px solid #000', padding: '8px' }}>Total</td>
                <td style={{ border: '1px solid #000', padding: '8px', fontWeight: 'bold' }}>₱60,000.00</td>
                <td style={{ border: '1px solid #000', padding: '8px', fontWeight: 'bold' }}>₱120,000.00</td>
              </tr>
            </tfoot>
          </table>
        </Card>
      </div>

      <div style={{ padding: '12px 24px 24px', borderBottom: '1px solid #e8eaed' }}>
        <Space size={12} align="start">
          <DollarOutlined style={{ fontSize: 24, color: '#6b7280', marginTop: 6 }} />
          <Title level={2} style={{ margin: 0, color: '#1a1a1a', fontWeight: 600 }}>
            Direct Payment to Scholars
          </Title>
        </Space>
        <Text strong style={{ color: '#6b7280', fontSize: 16, display: 'block', marginTop: 8 }}>
          CHEDROs may directly pay scholars under any of the following conditions
        </Text>
        <Typography style={{ color: '#6b7280', fontSize: 16 }}>
          <ol className="list-[lower-alpha]">
            <li>HEI has no Memorandum of Agreement (MOA) Annex J with CHEDRO;</li>
            <li>HEI has fewer than ten (10) scholars;</li>
            <li>HEI has unliquidated balances or transferred funds; or</li>
            <li>HEI has verified StuFAPs-related complaints/issues</li>
          </ol>
        </Typography>
      </div>

      <div style={{ padding: '12px 24px 24px', borderBottom: '1px solid #e8eaed' }}>
        <Space size={12} align="start">
          <FormOutlined style={{ fontSize: 24, color: '#6b7280', marginTop: 6 }} />
          <Title level={2} style={{ margin: 0, color: '#1a1a1a', fontWeight: 600 }}>
            Initial Payment/Requirements
          </Title>
        </Space>
        <Text strong style={{ color: '#6b7280', fontSize: 16, display: 'block', marginTop: 8 }}>
          Payment Type
        </Text>
        <Typography style={{ color: '#6b7280', fontSize: 16 }}>
          <ol className="list-decimal">
            <li>
              Certified true copy of Certificate of Registration/Enrollment (COR/COE) or
              system-generated registration document signed by registrar/authorized official
            </li>
            <li>
              College ID or any government-issued ID with signature, certification from the school
            </li>
            <li>
              Photocopy of active Landbank ATM card
            </li>
          </ol>
        </Typography>
      </div>

      <div style={{ padding: '12px 24px 24px', borderBottom: '1px solid #e8eaed' }}>
        <Space size={12} align="start">
          <ReconciliationOutlined style={{ fontSize: 24, color: '#6b7280', marginTop: 6 }} />
          <Title level={2} style={{ margin: 0, color: '#1a1a1a', fontWeight: 600 }}>
            Succeeding Payment/Requirements
          </Title>
        </Space>
        <Typography style={{ color: '#6b7280', fontSize: 16, marginTop: 8 }}>
          <ol className="list-decimal">
            <li>
              Certified true copy of Certificate of Registration/Enrollment (COR/COE) or
              system-generated registration document signed by registrar/authorized official
            </li>
            <li>
              Certified true copy of grades with GWA from previous semester/term signed by
              registrar/authorized official; Certification from HEI that the scholar is not a
              recipient of other national-funded scholarships for the current academic year
              (signed by Scholarship Coordinator or Registrar; submitted every start of the
              academic year)
            </li>
          </ol>
        </Typography>
      </div>

      <div style={{ padding: '12px 24px 24px', borderBottom: '1px solid #e8eaed' }}>
        <Space size={12} align="start">
          <ReadOutlined style={{ fontSize: 24, color: '#6b7280', marginTop: 6 }} />
          <Title level={2} style={{ margin: 0, color: '#1a1a1a', fontWeight: 600 }}>
            Responsibilities of Scholars
          </Title>
        </Space>
        <Typography style={{ color: '#6b7280', fontSize: 16, marginTop: 8 }}>
          <ol className="list-decimal">
            <li>
              Adhere to the provisions of the scholarship contract (Annex B-2) and other applicable guidelines.
            </li>
            <li>
              Enroll in BS in Statistics, BS in Applied Statistics programs, or programs identified by PSA offered in PHEIs with GR, SUCs or LUCs with COPC.
            </li>
            <li>
              Maintain a GWA of at least 80% or its equivalent.
            </li>
            <li>
              Enroll the required regular academic load based on the curriculum, for each school semester/trimester or term, except when the subjects are the last remaining subjects to complete the degree program.
            </li>
            <li>
              Complete the degree program within the number of years or period as prescribed in the curriculum.
            </li>
            <li>
              <strong>The scholar must secure a written approval of the concerned CHEDRO using Annex H prior to:</strong>
              <ol className="list-[lower-alpha] list-inside">
                <li>Transfer to another HEI;</li>
                <li>Shift to another recognized or certified priority programs; or</li>
                <li>
                  Leave of absence (LOA) which is allowed only once for a maximum of one (1) academic year but he/she is not eligible to claim financial benefits while on leave.
                </li>
              </ol>
            </li>
            <li>
              Refund to CHED the total financial benefits received if the scholarship has been terminated based on any grounds enumerated in Section 26.
            </li>
            <li>
              Exhibit good moral character and comply with the rules and regulations of CHED and HEI.
            </li>
            <li>
              Inform CHEDRO promptly on any changes in academic status, program, HEI, personal circumstances that may affect the scholarship eligibility.
            </li>
            <li>
              Submit required reports and documents within the deadline set in this PSG.
            </li>
            <li>
              Submit an accomplished graduate exit form using Annex I.
            </li>
          </ol>
        </Typography>
      </div>

      <div style={{ padding: '12px 24px 24px', borderBottom: '1px solid #e8eaed' }}>
        <Space size={12} align="start">
          <WarningOutlined style={{ fontSize: 24, color: '#6b7280', marginTop: 6 }} />
          <Title level={2} style={{ margin: 0, color: '#1a1a1a', fontWeight: 600 }}>
            Grounds for Scholarship Termination
          </Title>
        </Space>
        <Typography style={{ color: '#6b7280', fontSize: 16, marginTop: 8 }}>
          <ol className="list-decimal">
            <li>Breach of contract.</li>
            <li>Availment of another National Government funded scholarship program.</li>
            <li>Enrollment in non-recognized program of PHEIs or SUCs or non-certified program of LUCs.</li>
            <li>Enrollment in non-priority programs.</li>
            <li>Failure to maintain the required GWA.</li>
            <li>Failure to enroll the required regular load based on approved curriculum of the HEI.</li>
            <li>Dropping out.</li>
            <li>LOA of scholar must not be more than one (1) academic year.</li>
            <li>Shifting to another program or transferring to another HEI without approval from concerned CHEDRO.</li>
            <li>Any acts inimical to the government and/or CHED.</li>
            <li>Prima facie evidence of participation or involvement in hazing related activities.</li>
            <li>
              Transfer of HEI that involves a change of scholarship program from: Full-SSP (State Scholarship Program)
              to Full-PESFA (Private Education Student Financial Assistance), or vice versa, shall result in the automatic
              termination of the scholarship.
            </li>
          </ol>
        </Typography>
      </div>

      <div style={{ padding: '12px 24px 24px', borderBottom: '1px solid #e8eaed' }}>
        <Space size={12} align="start">
          <AuditOutlined style={{ fontSize: 24, color: '#6b7280', marginTop: 6 }} />
          <Title level={2} style={{ margin: 0, color: '#1a1a1a', fontWeight: 600 }}>
            Appeal
          </Title>
        </Space>
        <Text style={{ color: '#6b7280', fontSize: 16, display: 'block', marginTop: 8 }}>
          A scholar may submit a written appeal for reconsideration within seven (7) working days from receipt of the termination notice.
          The appeal must include reasons and supporting documents.
        </Text>
      </div>

      <div style={{ padding: '12px 24px 24px', borderBottom: '1px solid #e8eaed' }}>
        <Space size={12} align="start">
          <UserSwitchOutlined style={{ fontSize: 24, color: '#6b7280', marginTop: 6 }} />
          <Title level={2} style={{ margin: 0, color: '#1a1a1a', fontWeight: 600 }}>
            Replacement
          </Title>
        </Space>
        <Text style={{ color: '#6b7280', fontSize: 16, display: 'block', marginTop: 8 }}>
          Scholars who fail to confirm their Notice of Award (NOA) within fifteen (15) working days will be
          replaced by applicants from the Official Ranklist. Terminated scholars may also be replaced by the next eligible applicant with a GWA of at least 85% (Full) or 80% (Half).
        </Text>
      </div>

      <div style={{ padding: '12px 24px 24px', borderBottom: '1px solid #e8eaed' }}>
        <Space size={12} align="start">
          <FileAddOutlined style={{ fontSize: 24, color: '#6b7280', marginTop: 6 }} />
          <Title level={2} style={{ margin: 0, color: '#1a1a1a', fontWeight: 600 }}>
            Extension of Scholarship
          </Title>
        </Space>
        <Text style={{ color: '#6b7280', fontSize: 16, display: 'block', marginTop: 8 }}>
          Scholars who become irregular due to LOA may continue once re-enrolled.
          Extensions beyond the program duration are allowed only for exceptional reasons
          upon CHEDRO approval with documentation.
        </Text>
      </div>

      <div style={{ padding: '12px 24px 24px', borderBottom: '1px solid #e8eaed' }}>
        <Space size={12} align="start">
          <ProfileOutlined style={{ fontSize: 24, color: '#6b7280', marginTop: 6 }} />
          <Title level={2} style={{ margin: 0, color: '#1a1a1a', fontWeight: 600 }}>
            Transferee/Shiftee
          </Title>
        </Space>
        <Text style={{ color: '#6b7280', fontSize: 16, display: 'block', marginTop: 8 }}>
          A scholar who requested to transfer or shift and was
          approved by the CHEDRO can continue their scholarship for the semester even underload,
          provided with certification from the Dean of College on the units the scholar can only take, but
          for the succeeding semester, the scholar must take a regular load, or else the scholar will be
          terminated.
        </Text>
      </div>

      <div style={{ padding: '12px 24px 24px', borderBottom: '1px solid #e8eaed' }}>
        <Space size={12} align="start">
          <InteractionOutlined style={{ fontSize: 24, color: '#6b7280', marginTop: 6 }} />
          <Title level={2} style={{ margin: 0, color: '#1a1a1a', fontWeight: 600 }}>
            Refund
          </Title>
        </Space>
        <Text strong style={{ color: '#6b7280', fontSize: 16, display: 'block', marginTop: 8 }}>
          The total financial grant received under this CMO shall be refunded to CHED if the scholarship has been terminated on the following grounds:
        </Text>
        <Typography style={{ color: '#6b7280', fontSize: 16 }}>
          <ol className="list-decimal">
            <li>Enrollment in non-recognized program of PHEIs or SUCs or non-certified programof LUCs.</li>
            <li>Enrollment in non-priority programs.</li>
            <li>Any acts inimical to the government and/or CHED.</li>
            <li>Prima facie evidence of participation or involvement in hazing related activities.</li>
          </ol>
        </Typography>
      </div>

      <div style={{ padding: '12px 24px 24px' }}>
        <Space size={12} align="start">
          <FileSearchOutlined style={{ fontSize: 24, color: '#6b7280', marginTop: 6 }} />
          <Title level={2} style={{ margin: 0, color: '#1a1a1a', fontWeight: 600 }}>
            Procedures for Refund
          </Title>
        </Space>
        <Text strong style={{ color: '#6b7280', fontSize: 16, display: 'block', marginTop: 8 }}>
          The total financial grant received under this CMO shall be refunded to CHED if the scholarship has been terminated on the following grounds:
        </Text>
        <Typography style={{ color: '#6b7280', fontSize: 16 }}>
          <ol className="list-decimal">
            <li>
              Upon finding of any existence of ground for termination as enumerated in Section
              26 hereof, a scholar shall, after due process, refund the full amount defrayed by
              CHED for his/her scholarship under this CMO, within sixty (60) days from notice of
              the demand letter to refund issued by CHEDRO;
            </li>
            <li>
              In case of failure of the scholar to make the refund within the period prescribed,
              the concerned CHEDRO shall make the corresponding report/endorsement on the
              matter with recommendations to the CEB for its appropriate action
            </li>
            <li>
              The obligation to refund on the part of the scholar shall be specified in the NOA
              (Annex B-1) which is treated as a supplemental scholarship contract for purposes
              of this CMO.
            </li>
          </ol>
        </Typography>
      </div>

      <div style={{ padding: '12px 24px 24px', borderBottom: '1px solid #e8eaed' }}>
        <Space size={12} align="start">
          <WarningOutlined style={{ marginTop: 6, fontSize: 24, color: '#6b7280' }} />
          <Title level={2} style={{ margin: 0, color: '#1a1a1a', fontWeight: 600 }}>
            Forms
          </Title>
        </Space>
        <Typography style={{ marginTop: 8, color: '#6b7280', fontSize: 16 }}>
          <ul className="list-disc">
            <li>
              <a
                href="https://ched.gov.ph/wp-content/uploads/Annex-A-_Estatistikolar-Application-Form.pdf"
                className="text-blue-600 hover:underline"
                target="_blank"
                rel="noopener noreferrer"
              >
                Annex A – Scholarship Application Form (front) | data privacy consent (back)
              </a>
            </li>
            <li>
              <a
                href="https://ched.gov.ph/wp-content/uploads/Annex-B-1_Estat-NOA.pdf"
                className="text-blue-600 hover:underline"
                target="_blank"
                rel="noopener noreferrer"
              >
                Annex B-1 – Notice of Award (NOA)
              </a>
            </li>
            <li>
              <a
                href="https://ched.gov.ph/wp-content/uploads/Annex-B-2_Estat-Contract.pdf"
                className="text-blue-600 hover:underline"
                target="_blank"
                rel="noopener noreferrer"
              >
                Annex B-2 – Scholarship Contract
              </a>
            </li>
            <li>
              <a
                href="https://ched.gov.ph/wp-content/uploads/Annex-C_Estat-Ranklist.pdf"
                className="text-blue-600 hover:underline"
                target="_blank"
                rel="noopener noreferrer"
              >
                Annex C – Official Ranklist
              </a>
            </li>
            <li>
              <a
                href="https://ched.gov.ph/wp-content/uploads/Annex-D_Estat-Masterlist.pdf"
                className="text-blue-600 hover:underline"
                target="_blank"
                rel="noopener noreferrer"
              >
                Annex D – Masterlist
              </a>
            </li>
            <li>
              <a
                href="https://ched.gov.ph/wp-content/uploads/Annex-E-1_Estat-Database-for-Beneficiaries.pdf"
                className="text-blue-600 hover:underline"
                target="_blank"
                rel="noopener noreferrer"
              >
                Annex E-1 – Database of Beneficiaries
              </a>
            </li>
            <li>
              <a
                href="https://ched.gov.ph/wp-content/uploads/Annex-E-2_Estat-Transaction-and-Monitoring.pdf"
                className="text-blue-600 hover:underline"
                target="_blank"
                rel="noopener noreferrer"
              >
                Annex E-2 – Database for Transaction and Monitoring
              </a>
            </li>
            <li>
              <a
                href="https://ched.gov.ph/wp-content/uploads/Annex-F_StuFAPs-Estat-Forms.pdf"
                className="text-blue-600 hover:underline"
                target="_blank"
                rel="noopener noreferrer"
              >
                Annex F – StuFAP Forms  
              </a> 
              (by status, cy level, sex, type of HEI, special group, graduates, liquidation report form)
            </li>
            <li>
              <a
                href="https://ched.gov.ph/wp-content/uploads/Annex-G_Estat-HEIs-Billing-Statement.pdf"
                className="text-blue-600 hover:underline"
                target="_blank"
                rel="noopener noreferrer"
              >
                Annex G – HEIs Billing Statement Form
              </a>
            </li>
            <li>
              <a
                href="https://ched.gov.ph/wp-content/uploads/Annex-H_Estat-Template-Request-Form.pdf"
                className="text-blue-600 hover:underline"
                target="_blank"
                rel="noopener noreferrer"
              >
                Annex H – Template Request Form
              </a>
            </li>
            <li>
              <a
                href="https://ched.gov.ph/wp-content/uploads/Annex-I_Estat-Graduate-Exit-Form.pdf"
                className="text-blue-600 hover:underline"
                target="_blank"
                rel="noopener noreferrer"
              >
                Annex I – Graduate Exit Form
              </a>
            </li>
            <li>
              <a
                href="https://ched.gov.ph/wp-content/uploads/Annex-J_Estat-MOA.pdf"
                className="text-blue-600 hover:underline"
                target="_blank"
                rel="noopener noreferrer"
              >
                Annex J – Memorandum of Agreement (MOA)
              </a>
            </li>
            <li>
              <a
                href="https://ched.gov.ph/wp-content/uploads/Annex-K_Estat-Template-letter-to-scholar.pdf"
                className="text-blue-600 hover:underline"
                target="_blank"
                rel="noopener noreferrer"
              >
                Annex K – Template Letter to Scholar
              </a>
            </li>
            
          </ul>
        </Typography>
      </div>

      <div style={{ padding: '12px 24px 24px', borderBottom: '1px solid #e8eaed' }}>
        <Space size={12} align="start">
          <WarningOutlined style={{ marginTop: 6, fontSize: 24, color: '#6b7280' }} />
          <Title level={2} style={{ margin: 0, color: '#1a1a1a', fontWeight: 600 }}>
            Issuances
          </Title>
        </Space>
        <Typography style={{ marginTop: 8, color: '#6b7280', fontSize: 16 }}>
          <ul className="list-disc">
            <li>
              <a
                href="https://ched.gov.ph/wp-content/uploads/CMO-NO.-14-S.-2025.pdf"
                className="text-blue-600 hover:underline"
                target="_blank"
                rel="noopener noreferrer"
              >
                Memorandum from the Office of the Executive Director No. 336, series of 2025 – Call for Application for the CHED Merit Scholarship Program (CMSP) for Academic Year (AY) 2025-2026
              </a>
            </li>
            <br />
            <li>
              <a
                href="https://ched.gov.ph/wp-content/uploads/MOED-NO.-624-S.-2025-Estat-call-for-application-AY-2025-2026.pdf"
                className="text-blue-600 hover:underline"
                target="_blank"
                rel="noopener noreferrer"
              >
                CHED Memorandum Order No. 13, series of 2025 – Revised Policies and Guidelines for the CHED Merit Scholarship Program (CMSP)
              </a>
            </li>
            
            
          </ul>
        </Typography>
      </div>
    </div>
  );
}