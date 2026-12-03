// Doctor balance on the budget forms.
//   balance  = from earlier months + what we pay now − accrued by prescriptions
//   to pay   = what we owe the doctor this month (accrued − what's already on the balance)
// negative balance = we owe the doctor, positive = paid ahead
export const BTXT = {
  ka: { paid: 'რა თანხას ვუხდით ექიმს', toPay: 'გადასახდელი თანხა', balance: 'ექიმის ბალანსი', accrued: 'რეცეპტების მიხედვით დარიცხული თანხა', fromPrev: 'წინა თვეებიდან', owe: 'ექიმს ვალში ვართ', ahead: 'ექიმს ავანსად აქვს', even: 'ანგარიში სწორია' },
  en: { paid: 'What we pay the doctor', toPay: 'Amount to pay', balance: 'Doctor balance', accrued: 'Accrued from prescriptions', fromPrev: 'From previous months', owe: 'We owe the doctor', ahead: 'Doctor is paid ahead', even: 'Settled' },
  ru: { paid: 'Сколько платим врачу', toPay: 'Сумма к оплате', balance: 'Баланс врача', accrued: 'Начислено по рецептам', fromPrev: 'С прошлых месяцев', owe: 'Мы должны врачу', ahead: 'Врачу выплачено вперёд', even: 'Расчёт закрыт' },
}

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100

export function doctorBalance(computed, paid) {
  const opening = r2(computed?.openingBalance)
  const accrued = r2(computed?.payableAmt)
  const balance = r2(opening + (parseFloat(paid) || 0) - accrued)
  const toPay = r2(Math.max(0, accrued - opening))
  return { opening, accrued, balance, toPay }
}

export const balanceState = (n) => (n < 0 ? 'owe' : n > 0 ? 'ahead' : 'even')

// budgetKind: instead of a doctor a budget can be for a conference, samples or other things
// (no doctor -> no balance, nothing accrued). In the doctor picker they are the first options.
export const KIND_TXT = {
  ka: { conference: 'კონფერენცია', sample: 'ნიმუში', other: 'სხვადასხვა', note: 'ექიმის გარეშე — თანხა თანამშრომელზე ჩაიწერება' },
  en: { conference: 'Conference', sample: 'Sample', other: 'Miscellaneous', note: 'No doctor — the amount goes on the employee' },
  ru: { conference: 'Конференция', sample: 'Образец', other: 'Разное', note: 'Без врача — сумма записывается на сотрудника' },
}
export const KIND_PREFIX = 'kind:'
export const isKindId = (id) => typeof id === 'string' && id.startsWith(KIND_PREFIX)
export const kindOf = (id) => (isKindId(id) ? id.slice(KIND_PREFIX.length) : 'doctor')
export function kindOptions(locale) {
  const K = KIND_TXT[locale] || KIND_TXT.en
  return ['conference', 'sample', 'other'].map((k) => ({ _id: KIND_PREFIX + k, name: `★ ${K[k]}`, isKind: true }))
}
// label for a row from the budgets list / allotment
export function kindLabel(row, locale) {
  const K = KIND_TXT[locale] || KIND_TXT.en
  return row?.kind && row.kind !== 'doctor' ? K[row.kind] || row.doctorName : row?.doctorName
}
export const ZERO_COMPUTED = { advanceAmount: 0, salesAmount: 0, targetAmount: 0, prescriptionAmt: 0, payableAmt: 0, openingBalance: 0 }
