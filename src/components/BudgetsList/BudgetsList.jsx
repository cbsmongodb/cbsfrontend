'use client'

import { useEffect, useRef, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { apiFetch } from '@/lib/api'
import { formatDoctorLabel } from '@/lib/doctorLabel'
import SearchableSelect from '@/components/ResourceTable/SearchableSelect'
import './BudgetsList.css'
import { useTranslations } from 'next-intl'
import ReportLoader from '@/components/ReportLoader/ReportLoader'
import ExcelExportButton from '@/components/ExcelExportButton/ExcelExportButton'
import DateInput from '@/components/DateInput/DateInput'
import { fmtDate } from '@/lib/date'
import { kindLabel } from '@/components/BudgetNew/budgetBalance'

function fmtMoney(n) {
  const num = Number(n) || 0
  return num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export default function BudgetsList() {
  const tu = useTranslations('ui')
  const tp = useTranslations('plannings')
  const { locale } = useParams()
  const [doctors, setDoctors] = useState([])
  const [employees, setEmployees] = useState([])
  const [sections, setSections] = useState([])
  const [groups, setGroups] = useState([])

  const [search, setSearch] = useState('')
  const [doctorId, setDoctorId] = useState('')
  const [employeeId, setEmployeeId] = useState('')
  const [sectionId, setSectionId] = useState('')
  const [groupId, setGroupId] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [showInactive, setShowInactive] = useState(false)

  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(50)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    // each filter list loads on its own: one list this role may not read
    // must not empty the others or show "Forbidden" over the whole page
    apiFetch('/api/doctors?lite=1').then(setDoctors).catch(() => setDoctors([]))
    apiFetch('/api/employees?lite=1').then(setEmployees).catch(() => setEmployees([]))
    apiFetch('/api/admin/sections?lite=1').then(setSections).catch(() => setSections([]))
    apiFetch('/api/admin/groups?lite=1').then(setGroups).catch(() => setGroups([]))
  }, [])

  const loadSeq = useRef(0)
  async function load(targetPage = 1, size = pageSize) {
    const seq = ++loadSeq.current
    setLoading(true)
    setError('')
    try {
      const params = new URLSearchParams()
      params.set('page', targetPage)
      params.set('limit', size)
      params.set('isActive', showInactive ? 'false' : 'true')
      if (search.trim()) params.set('search', search.trim())
      if (doctorId) params.set('doctor', doctorId)
      if (employeeId) params.set('employee', employeeId)
      if (sectionId) params.set('section', sectionId)
      if (groupId) params.set('group', groupId)
      if (fromDate) params.set('fromDate', fromDate)
      if (toDate) params.set('toDate', toDate)

      const result = await apiFetch(`/api/budgets-list?${params}`)
      if (seq !== loadSeq.current) return
      setData(result)
      setPage(targetPage)
    } catch (err) {
      setError(err.message)
    } finally {
      if (seq === loadSeq.current) setLoading(false)
    }
  }

  useEffect(() => {
    load(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // typing in the search box searches by itself, 0.4 s after the last key
  const firstAutoSearch = useRef(true)
  useEffect(() => {
    if (firstAutoSearch.current) { firstAutoSearch.current = false; return }
    const id = setTimeout(() => load(1), 400)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, showInactive])

  // Excel: every budget that matches the current filters (all pages, not just the visible one)
  async function buildExcel() {
    const params = new URLSearchParams()
    params.set('isActive', showInactive ? 'false' : 'true')
    if (search.trim()) params.set('search', search.trim())
    if (doctorId) params.set('doctor', doctorId)
    if (employeeId) params.set('employee', employeeId)
    if (sectionId) params.set('section', sectionId)
    if (groupId) params.set('group', groupId)
    if (fromDate) params.set('fromDate', fromDate)
    if (toDate) params.set('toDate', toDate)
    let all = [], pg = 1, last = 1
    do {
      params.set('page', pg)
      params.set('limit', 500)
      const r = await apiFetch(`/api/budgets-list?${params}`)
      all = all.concat(r.docs || [])
      last = r.pages || 1
      pg++
    } while (pg <= last)
    const n = (v) => Math.round((Number(v) || 0) * 100) / 100
    return {
      headers: [tu('k096'), tu('k049'), tu('k166'), tu('k167'), tu('k077'), tu('k044'), tu('k163'), tu('k164'), tu('k168'),
        tu('k169'), tu('k170'), tu('k171'), tu('k172'), tu('k173'), tu('k174'), tu('k098')],
      rows: all.map((row) => [
        row.date ? (() => { const d = new Date(new Date(row.date).getTime() + 4 * 3600e3); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())) })() : '',
        kindLabel(row, locale) || '', row.profileName || '', { value: String(row.uniqueNumber || ''), kind: 'text' }, row.hospitals || '',
        row.employeeName || '', row.sectionName || '', row.groupName || '', row.regionName || '',
        n(row.payableAmt), n(row.paidAmount), n(row.advanceAmount), n(row.targetAmount), n(row.prescriptionAmt), n(row.salesAmount),
        row.isActive ? '✓' : '✗',
      ]),
    }
  }
  const excelPeriod = fromDate || toDate ? ` — ${fromDate || '…'} – ${toDate || '…'}` : ''

  async function handleToggleActive(id) {
    try {
      await apiFetch(`/api/budgets-list/${id}/toggle-active`, { method: 'PUT' })
      load(page)
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleDelete(id) {
    if (!confirm(tu('k160'))) return
    try {
      await apiFetch(`/api/budgets-list/${id}`, { method: 'DELETE' })
      load(page)
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="budgets-list-page">
      {loading && <ReportLoader variant="page" />}
      <div className="budgets-list-page-header">
        <h1>{tu('k161')}</h1>
        <div className="budgets-list-header-actions">
          <ExcelExportButton title={`${tu('k161')}${excelPeriod}`} fileName={`${tu('k161')}${excelPeriod}`} build={buildExcel} />
          <Link href={`/${locale}/dashboard/budgets/new`} className="btn budgets-list-new-btn">
            <span>{tu('k162')}</span>
          </Link>
        </div>
      </div>

      <div className="budgets-list-filters">
        <div className="budgets-list-filters-grid">
          <div className="budgets-list-field">
            <label>{tu('k090')}</label>
            <DateInput  className="field-input" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          </div>
          <div className="budgets-list-field">
            <label>{tu('k091')}</label>
            <DateInput  className="field-input" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </div>
          <div className="budgets-list-field">
            <label>{tu('k163')}</label>
            <SearchableSelect
              options={sections}
              value={sectionId}
              onChange={(v) => {
                setSectionId(v)
                setGroupId('')
              }}
              getLabel={(o) => o.name}
              placeholder={tu('k092')}
            />
          </div>
          <div className="budgets-list-field">
            <label>{tu('k164')}</label>
            <SearchableSelect
              options={groups}
              value={groupId}
              onChange={setGroupId}
              getLabel={(o) => o.name}
              placeholder={tu('k092')}
            />
          </div>
          <div className="budgets-list-field">
            <label>{tu('k044')}</label>
            <SearchableSelect
              options={employees}
              value={employeeId}
              onChange={setEmployeeId}
              getLabel={(o) => o.name || `${o.firstName} ${o.lastName}`}
              placeholder={tu('k092')}
            />
          </div>
          <div className="budgets-list-field">
            <label>{tu('k049')}</label>
            <SearchableSelect
              options={doctors}
              value={doctorId}
              onChange={setDoctorId}
              getLabel={formatDoctorLabel}
              placeholder={tu('k092')}
            />
          </div>
          <button type="button" className="btn budgets-list-search-btn" onClick={() => load(1)} disabled={loading}>
            <span>{loading ? <span className="btn-spinner" aria-hidden="true" /> : tu('k093')}</span>
          </button>
        </div>
        <div className="budgets-list-quicksearch-row">
          <input
            type="text"
            className="field-input"
            placeholder={tu('k165')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && load(1)}
          />
          <label className="budgets-list-inactive-toggle">
            <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />
            {tu('k095')}
          </label>
        </div>
      </div>

      {error && <p className="resource-error">{error}</p>}

      <div className="budgets-list-table-wrap">
        <table className="budgets-list-table">
          <thead>
            <tr>
              <th>{tu('k096')}</th>
              <th>{tu('k049')}</th>
              <th>{tu('k166')}</th>
              <th>{tu('k167')}</th>
              <th>{tu('k077')}</th>
              <th>{tu('k044')}</th>
              <th>{tu('k163')}</th>
              <th>{tu('k164')}</th>
              <th>{tu('k168')}</th>
              <th>{tu('k169')}</th>
              <th>{tu('k170')}</th>
              <th>{tu('k171')}</th>
              <th>{tu('k172')}</th>
              <th>{tu('k173')}</th>
              <th>{tu('k174')}</th>
              <th>{tu('k098')}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {data?.docs.map((row) => (
              <tr key={row._id}>
                <td data-label={tu('k096')}>{row.date ? fmtDate(row.date) : '—'}</td>
                <td data-label={tu('k049')} className={row.doctorIsBudgeted ? 'budgets-list-doctor-budgeted' : ''}>
                  {kindLabel(row, locale)}
                </td>
                <td data-label={tu('k166')}>{row.profileName}</td>
                <td data-label={tu('k167')}>{row.uniqueNumber}</td>
                <td data-label={tu('k077')} className="budgets-list-hospitals">{row.hospitals}</td>
                <td data-label={tu('k044')}>{row.employeeName}</td>
                <td data-label={tu('k163')}>{row.sectionName}</td>
                <td data-label={tu('k164')}>{row.groupName}</td>
                <td data-label={tu('k168')}>{row.regionName}</td>
                <td data-label={tu('k169')} className="budgets-list-num">{fmtMoney(row.payableAmt)}</td>
                <td data-label={tu('k170')} className="budgets-list-num budgets-list-paid">{fmtMoney(row.paidAmount)}</td>
                <td data-label={tu('k171')} className="budgets-list-num">{fmtMoney(row.advanceAmount)}</td>
                <td data-label={tu('k172')} className="budgets-list-num">{fmtMoney(row.targetAmount)}</td>
                <td data-label={tu('k173')} className="budgets-list-num">{fmtMoney(row.prescriptionAmt)}</td>
                <td data-label={tu('k174')} className="budgets-list-num budgets-list-sales">{fmtMoney(row.salesAmount)}</td>
                <td data-label={tu('k098')}>
                  <button
                    type="button"
                    className={`budgets-list-active-toggle ${row.isActive ? 'is-on' : ''}`}
                    onClick={() => handleToggleActive(row._id)}
                    title={row.isActive ? tu('k099') : tu('k100')}
                  >
                    <span />
                  </button>
                </td>
                <td data-label="" className="budgets-list-actions">
                  <Link href={`/${locale}/dashboard/budgets/new?id=${row._id}`} className="btn-gray btn-sm">
                    <span>{tu('k101')}</span>
                  </Link>
                  <button type="button" className="btn-gray btn-sm" onClick={() => handleDelete(row._id)}>
                    <span>{tu('k069')}</span>
                  </button>
                </td>
              </tr>
            ))}
            {data && data.docs.length === 0 && (
              <tr>
                <td colSpan={17}>{tu('k102')}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {data && (
        <div className="budgets-list-pagination">
          <button type="button" className="btn-gray btn-sm" disabled={page <= 1 || loading} onClick={() => load(1)} title="1">
            <span>«</span>
          </button>
          <button type="button" className="btn-gray btn-sm" disabled={page <= 1 || loading} onClick={() => load(page - 1)}>
            <span>←</span>
          </button>
          <span className="budgets-list-pagination-info">
            {page} / {data.pages} ({data.total} {tu('k103')}
          </span>
          <button type="button" className="btn-gray btn-sm" disabled={page >= data.pages || loading} onClick={() => load(page + 1)}>
            <span>→</span>
          </button>
          <button type="button" className="btn-gray btn-sm" disabled={page >= data.pages || loading} onClick={() => load(data.pages)} title={String(data.pages)}>
            <span>»</span>
          </button>
          <span className="budgets-list-pagination-size">
            {tp('showCount.prefix')}{' '}
            <select
              value={pageSize}
              onChange={(e) => {
                const size = Number(e.target.value)
                setPageSize(size)
                load(1, size)
              }}
            >
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
              <option value={200}>200</option>
            </select>{' '}
            {tp('showCount.suffix')}
          </span>
        </div>
      )}
    </div>
  )
}
