'use client'

// reimbEdit: the "total to pay" cell of the by-employee view. In a closed month
// the amount can be corrected (e.g. 130 -> 100 because 30 was already paid);
// the corrected amount is shown with the calculated one crossed out under it.
import { useState } from 'react'
import { apiFetch } from '@/lib/api'
import './ReimbEditCell.css'

export const RE_TXT = {
  ka: { edit: 'რედაქტირება', save: 'შენახვა', cancel: 'გაუქმება', reset: 'დაბრუნება გამოთვლილზე', note: 'შენიშვნა (მაგ. 30 ₾ უკვე გადაუხადეს)', was: 'იყო', by: 'შეცვალა', edited: 'რედაქტირებული', confirmReset: 'დავაბრუნო გამოთვლილ თანხაზე?' },
  en: { edit: 'Edit', save: 'Save', cancel: 'Cancel', reset: 'Back to calculated', note: 'Note (e.g. 30 ₾ already paid)', was: 'was', by: 'edited by', edited: 'Edited', confirmReset: 'Go back to the calculated amount?' },
  ru: { edit: 'Изменить', save: 'Сохранить', cancel: 'Отмена', reset: 'Вернуть расчётную', note: 'Примечание (напр. 30 ₾ уже выплачено)', was: 'было', by: 'изменил(а)', edited: 'Изменено', confirmReset: 'Вернуть расчётную сумму?' },
}

const fmt = (n) => `${(Number(n) || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} ₾`

export default function ReimbEditCell({ row, month, canEdit, locale, onChange }) {
  const T = RE_TXT[locale] || RE_TXT.en
  const edit = row.edit
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  function start() {
    setAmount(String(edit ? edit.amount : row.calcAmount))
    setNote(edit?.note || '')
    setErr('')
    setOpen(true)
  }

  async function save() {
    const v = parseFloat(amount)
    if (!(v >= 0)) return
    setBusy(true)
    setErr('')
    try {
      const saved = await apiFetch('/api/reports/reimbursement/edits', {
        method: 'PUT',
        body: JSON.stringify({ employee: row.employeeId, month, amount: v, original: row.calcAmount, note }),
      })
      onChange(row.employeeId, saved)
      setOpen(false)
    } catch (e) {
      setErr(e.message)
    } finally {
      setBusy(false)
    }
  }

  async function reset() {
    if (!window.confirm(T.confirmReset)) return
    setBusy(true)
    setErr('')
    try {
      await apiFetch(`/api/reports/reimbursement/edits/${row.employeeId}?month=${month}`, { method: 'DELETE' })
      onChange(row.employeeId, null)
      setOpen(false)
    } catch (e) {
      setErr(e.message)
    } finally {
      setBusy(false)
    }
  }

  if (open) {
    return (
      <div className="re-form">
        <div className="re-form-line">
          <input
            type="number" inputMode="decimal" min="0" className="field-input re-amount" autoFocus
            value={amount} onChange={(e) => setAmount(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setOpen(false) }}
          />
          <button type="button" className="re-btn re-ok" title={T.save} aria-label={T.save} onClick={save} disabled={busy || !(parseFloat(amount) >= 0)}>
            {busy ? <span className="btn-spinner" aria-hidden="true" /> : '✓'}
          </button>
          <button type="button" className="re-btn" title={T.cancel} aria-label={T.cancel} onClick={() => setOpen(false)} disabled={busy}>✕</button>
        </div>
        <input type="text" className="field-input re-note" placeholder={T.note} value={note} maxLength={300}
          onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />
        <div className="re-form-foot">
          <small>{T.was}: {fmt(row.calcAmount)}</small>
          {edit && <button type="button" className="re-link" onClick={reset} disabled={busy}>↺ {T.reset}</button>}
        </div>
        {err && <small className="re-err">{err}</small>}
      </div>
    )
  }

  const tip = edit
    ? `${T.edited}${edit.editedBy ? ` · ${T.by}: ${edit.editedBy}` : ''}${edit.updatedAt ? ` · ${new Date(edit.updatedAt).toLocaleDateString('en-GB')}` : ''}`
    : undefined

  return (
    <div className={`re-cell ${edit ? 'is-edited' : ''}`} title={tip}>
      <div className="re-main">
        <span className="re-value">{fmt(row.amount)}</span>
        {canEdit && (
          <button type="button" className="re-btn re-pencil" title={T.edit} aria-label={T.edit} onClick={start}>
            <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg>
          </button>
        )}
      </div>
      {edit && (
        <div className="re-meta">
          <s>{fmt(row.calcAmount)}</s>
          {edit.note && <span className="re-note-text">{edit.note}</span>}
        </div>
      )}
    </div>
  )
}
