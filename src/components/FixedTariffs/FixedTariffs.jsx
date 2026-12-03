'use client'

// fixedTariff: people who get the same travel money every month (Regions page).
// The Reimbursement report and the Expenses Excel use this amount for them
// instead of "visit days × region amount".
import { useEffect, useState } from 'react'
import { useLocale } from 'next-intl'
import { apiFetch } from '@/lib/api'
import SearchableSelect from '@/components/ResourceTable/SearchableSelect'
import './FixedTariffs.css'

export const FT_TXT = {
  ka: { title: 'ფიქსირებული ტარიფები', sub: 'ამ ადამიანებს ყოველთვე ერთსა და იმავე თანხას ვუხდით — ვიზიტების მიუხედავად', employee: 'თანამშრომელი', amount: 'თანხა თვეში (₾)', add: 'დამატება', pick: 'აირჩიე…', empty: 'ჯერ არავინაა', del: 'წაშლა', confirm: 'წავშალო ფიქსირებული ტარიფი?', label: 'ფიქსირებული ტარიფი', perMonth: '₾ / თვე' },
  en: { title: 'Fixed tariffs', sub: 'These people get the same amount every month, regardless of visits', employee: 'Employee', amount: 'Amount per month (₾)', add: 'Add', pick: 'Choose…', empty: 'Nobody yet', del: 'Delete', confirm: 'Delete this fixed tariff?', label: 'Fixed tariff', perMonth: '₾ / month' },
  ru: { title: 'Фиксированные тарифы', sub: 'Эти сотрудники получают одну и ту же сумму каждый месяц, независимо от визитов', employee: 'Сотрудник', amount: 'Сумма в месяц (₾)', add: 'Добавить', pick: 'Выберите…', empty: 'Пока никого', del: 'Удалить', confirm: 'Удалить фиксированный тариф?', label: 'Фиксированный тариф', perMonth: '₾ / мес.' },
}

export default function FixedTariffs() {
  const locale = useLocale()
  const T = FT_TXT[locale] || FT_TXT.en
  const [rows, setRows] = useState([])
  const [employees, setEmployees] = useState([])
  const [employeeId, setEmployeeId] = useState('')
  const [amount, setAmount] = useState('')
  const [edits, setEdits] = useState({})
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')

  const load = () => apiFetch('/api/admin/fixed-tariffs').then(setRows).catch((e) => setError(e.message))
  useEffect(() => {
    load()
    apiFetch('/api/employees?lite=1').then(setEmployees).catch(() => {})
  }, [])

  async function save(empId, value) {
    setError('')
    setBusy(empId)
    try {
      await apiFetch(`/api/admin/fixed-tariffs/${empId}`, { method: 'PUT', body: JSON.stringify({ amount: parseFloat(value) }) })
      await load()
      return true
    } catch (e) {
      setError(e.message)
      return false
    } finally {
      setBusy('')
    }
  }

  async function add() {
    if (!employeeId || !(parseFloat(amount) > 0)) return
    if (await save(employeeId, amount)) { setEmployeeId(''); setAmount('') }
  }

  async function remove(empId) {
    if (!window.confirm(T.confirm)) return
    setBusy(empId)
    try {
      await apiFetch(`/api/admin/fixed-tariffs/${empId}`, { method: 'DELETE' })
      await load()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy('')
    }
  }

  const taken = new Set(rows.map((r) => r.employee))
  const free = employees.filter((e) => !taken.has(String(e._id)))

  return (
    <section className="ft-card">
      <div className="ft-head">
        <h2>{T.title}</h2>
        <p>{T.sub}</p>
      </div>
      {error && <p className="resource-error">{error}</p>}

      <div className="ft-add">
        <div className="ft-field ft-emp">
          <label>{T.employee}</label>
          <SearchableSelect options={free} value={employeeId} onChange={(v) => setEmployeeId(v || '')} getLabel={(o) => o.name || `${o.firstName} ${o.lastName}`} placeholder={T.pick} />
        </div>
        <div className="ft-field ft-amt">
          <label>{T.amount}</label>
          <input type="number" inputMode="decimal" min="0" className="field-input" value={amount} placeholder="0" onChange={(e) => setAmount(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
        </div>
        <button type="button" className="btn" onClick={add} disabled={!employeeId || !(parseFloat(amount) > 0) || !!busy}>
          <span>{T.add}</span>
        </button>
      </div>

      {rows.length === 0 ? (
        <p className="ft-empty">{T.empty}</p>
      ) : (
        <ul className="ft-list">
          {rows.map((r) => {
            const v = edits[r.employee] ?? String(r.amount)
            const changed = parseFloat(v) !== r.amount
            return (
              <li key={r.employee} className="ft-row">
                <span className="ft-name">{r.employeeName}</span>
                <span className="ft-val">
                  <input
                    type="number" inputMode="decimal" min="0" className="field-input" value={v}
                    onChange={(e) => setEdits((x) => ({ ...x, [r.employee]: e.target.value }))}
                    onBlur={() => changed && parseFloat(v) > 0 && save(r.employee, v).then(() => setEdits((x) => { const n = { ...x }; delete n[r.employee]; return n }))}
                    onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                    disabled={busy === r.employee}
                  />
                  <small>{T.perMonth}</small>
                </span>
                <button type="button" className="ft-del" title={T.del} aria-label={T.del} onClick={() => remove(r.employee)} disabled={busy === r.employee}>✕</button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
