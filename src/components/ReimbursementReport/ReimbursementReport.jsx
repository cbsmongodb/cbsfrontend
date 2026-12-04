'use client'

import { useEffect, useMemo, useState } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import { apiFetch, apiDownload } from '@/lib/api'
import SearchableSelect from '@/components/ResourceTable/SearchableSelect'
import './ReimbursementReport.css'
import '@/components/ExcelExportButton/ExcelExportButton.css'
import ReportLoader from '@/components/ReportLoader/ReportLoader'
import { fmtDate } from '@/lib/date'
import { FT_TXT } from '@/components/FixedTariffs/FixedTariffs'
import ReimbEditCell, { RE_TXT } from './ReimbEditCell'
import { exportReimbGroupsXlsx } from '@/lib/reimbGroupsExcel'

const LOCALE_TAG = { ka: 'ka-GE', en: 'en-GB', ru: 'ru-RU' }
const localeTag = (locale) => LOCALE_TAG[locale] || 'ka-GE'

// byGroups: texts of the "by groups" view
const GR_TXT = {
  ka: { view: 'ჯგუფების მიხედვით', other: 'სხვა', head: 'დივიზიონის ხელმძღვანელი', noGroup: 'ჯგუფის გარეშე', people: 'კაცი',
    excel: 'Excel ჯგუფებით', title: 'ანაზღაურება ჯგუფების მიხედვით', employee: 'თანამშრომელი', group: 'ჯგუფი', division: 'დივიზიონი', regions: 'რეგიონები', days: 'დღე', period: 'პერიოდი', calculated: 'გამოთვლილი', toPay: 'გადასახდელი', note: 'შენიშვნა', edited: 'რედაქტირებული', total: 'სულ' },
  en: { view: 'By groups', other: 'Other', head: 'Division head', noGroup: 'No group', people: 'people',
    excel: 'Excel by groups', title: 'Reimbursement by groups', employee: 'Employee', group: 'Group', division: 'Division', regions: 'Regions', days: 'Days', period: 'Period', calculated: 'Calculated', toPay: 'To pay', note: 'Note', edited: 'Edited', total: 'Total' },
  ru: { view: 'По группам', other: 'Другие', head: 'Руководитель дивизиона', noGroup: 'Без группы', people: 'чел.',
    excel: 'Excel по группам', title: 'Возмещение по группам', employee: 'Сотрудник', group: 'Группа', division: 'Дивизион', regions: 'Регионы', days: 'Дни', period: 'Период', calculated: 'Рассчитано', toPay: 'К оплате', note: 'Примечание', edited: 'Изменено', total: 'Итого' },
}

const pad2 = (n) => String(n).padStart(2, '0')
function toInputDate(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

// the report works by whole months: "2026-10" -> 2026-10-01 … 2026-10-31
function monthRange(ym) {
  const [y, m] = ym.split('-').map(Number)
  return { from: `${ym}-01`, to: `${ym}-${pad2(new Date(y, m, 0).getDate())}` }
}
function defaultFrom() {
  return monthRange(toInputDate(new Date()).slice(0, 7)).from
}
function defaultTo() {
  return monthRange(toInputDate(new Date()).slice(0, 7)).to
}

export default function ReimbursementReport() {
  const t = useTranslations('reports')
  const locale = useLocale()
  const [employees, setEmployees] = useState([])

  const [from, setFrom] = useState(defaultFrom())
  const [to, setTo] = useState(defaultTo())
  const [employeeId, setEmployeeId] = useState('')
  const [search, setSearch] = useState('')
  const [divisionId, setDivisionId] = useState('')
  const [divisions, setDivisions] = useState([])
  const [view, setView] = useState('details') // details | employees | groups
  const [org, setOrg] = useState(null) // byGroups: { blocks, people }
  const [page, setPage] = useState(0)

  const [rows, setRows] = useState([])
  // reimbEdit: corrected amounts of the loaded month { employeeId: edit }
  const [edits, setEdits] = useState({})
  const [editMonth, setEditMonth] = useState(null) // { ym, closed } when one whole month is loaded
  const [loading, setLoading] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState('')
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    async function loadOptions() {
      try {
        const e = await apiFetch('/api/employees?lite=1')
        setEmployees(e)
        apiFetch('/api/reports/reimbursement/divisions').then(setDivisions).catch(() => {})
        apiFetch('/api/reports/reimbursement/org').then(setOrg).catch(() => {})
      } catch (err) {
        setError(err.message)
      }
    }
    loadOptions()
    loadReport()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function loadReport() {
    setLoading(true)
    setError('')
    try {
      const params = new URLSearchParams()
      // empty dates would mean "the whole history" -> fall back to the last 7 days
      const f = from || defaultFrom()
      const tt = to || defaultTo()
      if (!from) setFrom(f)
      if (!to) setTo(tt)
      params.set('from', f)
      params.set('to', tt)
      if (employeeId) params.set('employee', employeeId)
      if (divisionId) params.set('division', divisionId)
      const data = await apiFetch(`/api/reports/reimbursement?${params}`)
      const fixedLabel = (FT_TXT[locale] || FT_TXT.en).label
      setRows((data || []).map((r) => (r.fixed ? { ...r, regionName: fixedLabel } : r)))
      const ym = f.slice(0, 7)
      const whole = monthRange(ym)
      if (f === whole.from && tt === whole.to) {
        try {
          const e = await apiFetch(`/api/reports/reimbursement/edits?month=${ym}`)
          setEdits(Object.fromEntries((e.edits || []).map((x) => [x.employee, x])))
          setEditMonth({ ym, closed: !!e.closed, canEdit: !!e.canEdit })
        } catch {
          setEdits({})
          setEditMonth(null)
        }
      } else {
        setEdits({})
        setEditMonth(null)
      }
      setLoaded(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  // travel expenses in the Expenses_YYYY.xlsx look, for the dates / filters chosen below
  const [yearlyBusy, setYearlyBusy] = useState(false)
  async function downloadYearly() {
    setYearlyBusy(true)
    setError('')
    try {
      const params = new URLSearchParams()
      const f = from || defaultFrom()
      const tt = to || defaultTo()
      if (!from) setFrom(f)
      if (!to) setTo(tt)
      params.set('from', f)
      params.set('to', tt)
      if (employeeId) params.set('employee', employeeId)
      if (divisionId) params.set('division', divisionId)
      await apiDownload(`/api/reports/reimbursement/expenses?${params}`)
    } catch (err) {
      setError(err.message)
    } finally {
      setYearlyBusy(false)
    }
  }

  async function handleExport() {
    setExporting(true)
    setError('')
    try {
      const params = new URLSearchParams()
      if (from) params.set('from', from)
      if (to) params.set('to', to)
      if (employeeId) params.set('employee', employeeId)
      await apiDownload(`/api/reports/reimbursement/export?${params}`)
    } catch (err) {
      setError(err.message)
    } finally {
      setExporting(false)
    }
  }

  const visibleRows = useMemo(() => {
    if (!search.trim()) return rows
    const q = search.trim().toLowerCase()
    return rows.filter(
      (r) => r.employeeName.toLowerCase().includes(q) || r.regionName.toLowerCase().includes(q)
    )
  }, [rows, search])

  const totals = useMemo(() => {
    let totalAmount = visibleRows.reduce((sum, r) => sum + (r.amount || 0), 0)
    // corrected people count with their corrected amount
    const perEmp = new Map()
    visibleRows.forEach((r) => { if (r.employeeId) perEmp.set(r.employeeId, (perEmp.get(r.employeeId) || 0) + (r.amount || 0)) })
    let edited = 0
    perEmp.forEach((calc, id) => { if (edits[id]) { totalAmount += edits[id].amount - calc; edited++ } })
    totalAmount = Math.round(totalAmount * 100) / 100
    const uniqueEmployees = new Set(visibleRows.map((r) => r.employeeName)).size
    return { totalAmount, uniqueEmployees, rows: visibleRows.length, edited }
  }, [visibleRows, edits])

  // one line per person: total for the whole period
  const byEmployee = useMemo(() => {
    const m = new Map()
    visibleRows.forEach((r) => {
      const k = r.employeeId || r.employeeName
      if (!m.has(k)) m.set(k, { employeeId: r.employeeId, employeeName: r.employeeName, days: 0, amount: 0, regions: new Set(), first: r.date, last: r.date })
      const x = m.get(k)
      if (!r.fixed) x.days += 1 // a fixed-tariff month is not a visit day
      x.amount += r.amount || 0
      if (r.regionName) x.regions.add(r.regionName)
      if (new Date(r.date) < new Date(x.first)) x.first = r.date
      if (new Date(r.date) > new Date(x.last)) x.last = r.date
    })
    return [...m.values()]
      .map((x) => {
        const calcAmount = Math.round(x.amount * 100) / 100
        const edit = x.employeeId ? edits[x.employeeId] : null
        return { ...x, calcAmount, edit, amount: edit ? edit.amount : calcAmount }
      })
      .sort((a, b) => b.amount - a.amount || a.employeeName.localeCompare(b.employeeName))
  }, [visibleRows, edits])

  // pages of 50
  const PAGE = 50
  // sorting by a column (click the header)
  const [sort, setSort] = useState({ key: '', dir: 'asc' })
  useEffect(() => { setSort({ key: '', dir: 'asc' }) }, [view])
  function toggleSort(key) {
    setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'amount' || key === 'days' || key === 'date' ? 'desc' : 'asc' }))
    setPage(0)
  }
  const sortValue = (r, key) => {
    if (key === 'date') return new Date(r.date).getTime()
    if (key === 'regions') return [...(r.regions || [])].join(', ')
    return r[key]
  }
  const baseList = view === 'employees' || view === 'groups' ? byEmployee : visibleRows
  const list = !sort.key ? baseList : [...baseList].sort((a, b) => {
    const x = sortValue(a, sort.key), y = sortValue(b, sort.key)
    const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? ''), 'ka')
    return sort.dir === 'asc' ? c : -c
  })
  const sortTh = (key, label) => (
    <th className="reimb-sortable" data-sort={sort.key === key ? sort.dir : 'none'} onClick={() => toggleSort(key)}>{label}</th>
  )
  const pageCount = Math.max(1, Math.ceil(list.length / PAGE))
  const safePage = Math.min(page, pageCount - 1)
  const pageRows = list.slice(safePage * PAGE, safePage * PAGE + PAGE)
  useEffect(() => { setPage(0) }, [rows, search, view])

  // byGroups: division block (head first) -> group (group head first) -> reps, with subtotals
  const G = GR_TXT[locale] || GR_TXT.en
  const grouped = useMemo(() => {
    if (view !== 'groups') return []
    const blocks = new Map()
    const blockMeta = new Map((org?.blocks || []).map((b) => [b.key, b]))
    const r2 = (n) => Math.round(n * 100) / 100
    list.forEach((r, idx) => {
      const p = (r.employeeId && org?.people?.[r.employeeId]) || { block: 'other', group: '', groupName: '', rank: 2, groupOrder: 9999 }
      const meta = blockMeta.get(p.block)
      if (!blocks.has(p.block)) blocks.set(p.block, { key: p.block, title: meta?.title || G.other, order: meta ? meta.order : 9999, heads: [], groups: new Map(), total: 0, count: 0 })
      const b = blocks.get(p.block)
      b.total += r.amount || 0
      b.count++
      if (p.rank === 0) { b.heads.push(r); return }
      const gk = p.group || '_none'
      if (!b.groups.has(gk)) b.groups.set(gk, { key: gk, name: p.groupName || G.noGroup, order: p.group ? p.groupOrder : 9999, rows: [], total: 0 })
      const g = b.groups.get(gk)
      g.rows.push({ r, rank: p.rank, idx })
      g.total += r.amount || 0
    })
    return [...blocks.values()].sort((a, b) => a.order - b.order).map((b) => ({
      ...b,
      total: r2(b.total),
      groups: [...b.groups.values()].sort((a, c) => a.order - c.order).map((g) => ({
        ...g,
        total: r2(g.total),
        // group head first, then the list order (amount, or the column you sorted by)
        rows: g.rows.sort((a, c) => a.rank - c.rank || a.idx - c.idx).map((x) => x.r),
      })),
    }))
  }, [view, list, org, G])

  // byGroups Excel: exactly what the "by groups" view shows (edited amounts included)
  const [groupsBusy, setGroupsBusy] = useState(false)
  async function downloadGroups() {
    setGroupsBusy(true)
    try {
      const month = new Date(`${(from || defaultFrom()).slice(0, 7)}-01T12:00:00`).toLocaleDateString(localeTag(locale), { month: 'long', year: 'numeric' })
      const stamp = new Date().toLocaleString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
      await exportReimbGroupsXlsx({
        title: `${G.title} — ${month}`,
        subtitle: `Global CBS · ${stamp}`,
        fileName: `${G.title} ${(from || defaultFrom()).slice(0, 7)}`,
        blocks: grouped,
        T: G,
        fmtDate,
      })
    } catch (e) {
      console.error(e)
      setError(e.message)
    } finally {
      setGroupsBusy(false)
    }
  }

  return (
    <div className="reimbursement-report">
      <div className="reimbursement-header">
        <div className="report-title-row report-title-row-spread">
          <h1>{t('reimbursement.title')}</h1>
          <span className="excel-export">
            <button type="button" className="excel-export-btn" onClick={downloadYearly} disabled={yearlyBusy || loading} title={t('reimbursement.yearlyHint')}>
              {yearlyBusy ? <span className="btn-spinner" aria-hidden="true" /> : (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <rect x="3" y="3" width="18" height="18" rx="4" fill="#1D7A45" />
                  <path d="M8 8l8 8M16 8l-8 8" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
                </svg>
              )}
              <span>{t('common.exportExcel')}</span>
            </button>
          </span>
          {loading && <ReportLoader />}
        </div>
      </div>

      <div className="reimbursement-filters-card">
        <div className="reimbursement-filters-grid">
          <div className="reimbursement-field">
            <label>{t('common.month')}</label>
            <input
              type="month"
              className="field-input"
              value={(from || defaultFrom()).slice(0, 7)}
              onChange={(e) => {
                if (!e.target.value) return
                const r = monthRange(e.target.value)
                setFrom(r.from)
                setTo(r.to)
              }}
            />
          </div>
          <div className="reimbursement-field">
            <label>{t('common.employee')}</label>
            <SearchableSelect
              options={employees}
              value={employeeId}
              onChange={setEmployeeId}
              getLabel={(o) => o.name || `${o.firstName} ${o.lastName}`}
              placeholder={t('common.all')}
            />
          </div>
          <div className="reimbursement-field">
            <label>{t('reimbursement.division')}</label>
            <select className="field-input" value={divisionId} onChange={(e) => setDivisionId(e.target.value)}>
              <option value="">{t('reimbursement.allDivisions')}</option>
              {divisions.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}
            </select>
          </div>
          <button type="button" className="btn reimbursement-search-btn" onClick={loadReport} disabled={loading}>
            <span>{loading ? <span className="btn-spinner" aria-hidden="true" /> : t('common.search')}</span>
          </button>
        </div>

        <input
          type="text"
          className="field-input"
          placeholder={t('reimbursement.searchPlaceholder')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ marginTop: 12, width: '100%', maxWidth: 320 }}
        />
      </div>

      {error && <p className="resource-error">{error}</p>}

      {loaded && (
        <div className="reimbursement-summary">
          <div className="reimbursement-summary-item highlight">
            <span>{totals.totalAmount.toLocaleString(localeTag(locale))} ₾</span>
            <label>{t('reimbursement.total')}</label>
          </div>
          <div className="reimbursement-summary-item">
            <span>{totals.rows}</span>
            <label>{t('reimbursement.records')}</label>
          </div>
          <div className="reimbursement-summary-item">
            <span>{totals.uniqueEmployees}</span>
            <label>{t('common.employee')}</label>
          </div>
          {totals.edited > 0 && (
            <div className="reimbursement-summary-item">
              <span>✎ {totals.edited}</span>
              <label>{(RE_TXT[locale] || RE_TXT.en).edited}</label>
            </div>
          )}
        </div>
      )}

      {loaded && (
        <div className="reimb-view-toggle" role="tablist">
          <button type="button" className={view === 'details' ? 'active' : ''} onClick={() => setView('details')}>{t('reimbursement.viewDetails')}</button>
          <button type="button" className={view === 'employees' ? 'active' : ''} onClick={() => setView('employees')}>{t('reimbursement.viewByEmployee')}</button>
          <button type="button" className={view === 'groups' ? 'active' : ''} onClick={() => setView('groups')}>{G.view}</button>
          {view === 'groups' && grouped.length > 0 && (
            <button type="button" className="reimb-groups-excel" onClick={downloadGroups} disabled={groupsBusy}>
              {groupsBusy ? <span className="btn-spinner" aria-hidden="true" /> : (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <rect x="3" y="3" width="18" height="18" rx="4" fill="#1D7A45" />
                  <path d="M8 8l8 8M16 8l-8 8" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
                </svg>
              )}
              <span>{G.excel}</span>
            </button>
          )}
        </div>
      )}

      <div className="reimbursement-table-scroll">
        {view === 'details' ? (
          <table className="reimbursement-table">
            <thead>
              <tr>
                {sortTh('date', t('reimbursement.period'))}
                {sortTh('employeeName', t('reimbursement.performer'))}
                {sortTh('regionName', t('reimbursement.region'))}
                {sortTh('amount', t('reimbursement.amount'))}
              </tr>
            </thead>
            <tbody>
              {pageRows.map((r, i) => (
                <tr key={i}>
                  <td>{fmtDate(r.date)}</td>
                  <td>{r.employeeName}</td>
                  <td>{r.regionName}</td>
                  <td className="reimbursement-amount">{r.amount} ₾</td>
                </tr>
              ))}
              {loaded && pageRows.length === 0 && (
                <tr><td colSpan={4}>{t('common.noRecords')}</td></tr>
              )}
            </tbody>
          </table>
        ) : (
          <table className="reimbursement-table">
            <thead>
              <tr>
                {sortTh('employeeName', t('reimbursement.performer'))}
                {sortTh('regions', t('reimbursement.regions'))}
                {sortTh('days', t('reimbursement.days'))}
                <th>{t('reimbursement.fromTo')}</th>
                {sortTh('amount', t('reimbursement.totalToPay'))}
              </tr>
            </thead>
            <tbody>
              {view === 'groups' ? grouped.map((b) => (
                <GroupBlock key={b.key} b={b} G={G} empRow={(r, k, cls) => (
                  <tr key={k} className={cls}>
                    <td className="reimb-strong">{r.employeeName}</td>
                    <td>{[...r.regions].join(', ')}</td>
                    <td>{r.days}</td>
                    <td>{fmtDate(r.first)} – {fmtDate(r.last)}</td>
                    <td className="reimbursement-amount reimb-strong">
                      <ReimbEditCell
                        row={r}
                        month={editMonth?.ym}
                        canEdit={!!editMonth?.canEdit && !!r.employeeId}
                        locale={locale}
                        onChange={(id, e) => setEdits((x) => { const n = { ...x }; if (e) n[id] = e; else delete n[id]; return n })}
                      />
                    </td>
                  </tr>
                )} />
              )) : pageRows.map((r, i) => (
                <tr key={i}>
                  <td className="reimb-strong">{r.employeeName}</td>
                  <td>{[...r.regions].join(', ')}</td>
                  <td>{r.days}</td>
                  <td>{fmtDate(r.first)} – {fmtDate(r.last)}</td>
                  <td className="reimbursement-amount reimb-strong">
                    <ReimbEditCell
                      row={r}
                      month={editMonth?.ym}
                      canEdit={!!editMonth?.canEdit && !!r.employeeId}
                      locale={locale}
                      onChange={(id, e) => setEdits((x) => { const n = { ...x }; if (e) n[id] = e; else delete n[id]; return n })}
                    />
                  </td>
                </tr>
              ))}
              {loaded && pageRows.length === 0 && (
                <tr><td colSpan={5}>{t('common.noRecords')}</td></tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      {pageCount > 1 && view !== 'groups' && (
        <div className="reimb-pagination">
          <button type="button" onClick={() => setPage(0)} disabled={safePage === 0}>«</button>
          <button type="button" onClick={() => setPage(safePage - 1)} disabled={safePage === 0}>‹</button>
          <span>{safePage * PAGE + 1}–{Math.min((safePage + 1) * PAGE, list.length)} / {list.length}</span>
          <button type="button" onClick={() => setPage(safePage + 1)} disabled={safePage >= pageCount - 1}>›</button>
          <button type="button" onClick={() => setPage(pageCount - 1)} disabled={safePage >= pageCount - 1}>»</button>
        </div>
      )}
    </div>
  )
}

// byGroups: one division block -> its head(s), then each group with its subtotal
function GroupBlock({ b, G, empRow }) {
  const money = (n) => `${(Number(n) || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} ₾`
  return (
    <>
      <tr className="reimb-block-row">
        <td colSpan={4}>{b.title} <span className="reimb-block-count">· {b.count} {G.people}</span></td>
        <td className="reimbursement-amount">{money(b.total)}</td>
      </tr>
      {b.heads.map((r, i) => empRow(r, `h${i}`, 'reimb-head-row'))}
      {b.groups.map((g) => [
        <tr key={`g-${g.key}`} className="reimb-group-row">
          <td colSpan={4}>{g.name} <span className="reimb-block-count">· {g.rows.length}</span></td>
          <td className="reimbursement-amount">{money(g.total)}</td>
        </tr>,
        ...g.rows.map((r, i) => empRow(r, `${g.key}-${i}`, '')),
      ])}
    </>
  )
}
