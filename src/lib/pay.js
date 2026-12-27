import { createPayslip, deletePayslip, updatePayslip } from '../api/payroll'
import { tint } from '../theme'

/**
 * "Basic + birthdays": the basic salary covers the first birthdays of the month,
 * and each one after is paid by its day. The rates are per person and come from
 * the server; nothing here assumes 600, 750 or 900.
 */
export const DAY_KINDS = [
  { key: 'regular', label: 'Regular day', hue: tint.cyan },
  { key: 'sunday', label: 'Sunday', hue: tint.purple },
  { key: 'holiday', label: 'Holiday', hue: tint.gold },
]
export const COVERED = { key: 'covered', label: 'In basic', hue: 'var(--label-3)' }
export const dayKind = (key) => DAY_KINDS.find((k) => k.key === key) ?? COVERED

const PAY_TYPES = { monthly: 'Monthly salary', hourly: 'Hourly', per_event: 'Per birthday', birthday_plan: 'Basic + birthdays' }
export const payTypeLabel = (key) => PAY_TYPES[key] ?? PAY_TYPES.monthly

/** The extra birthdays of a month plan as [{ key, label, hue, count, rate }]. */
export const planExtras = (plan) => [
  { ...DAY_KINDS[0], count: plan.extraRegular, rate: plan.rateRegular },
  { ...DAY_KINDS[1], count: plan.extraSunday, rate: plan.rateSunday },
  { ...DAY_KINDS[2], count: plan.extraHoliday, rate: plan.rateHoliday },
]
export const slipExtras = (slip) => [
  { ...DAY_KINDS[0], count: slip.regularCount, rate: slip.rateRegular },
  { ...DAY_KINDS[1], count: slip.sundayCount, rate: slip.rateSunday },
  { ...DAY_KINDS[2], count: slip.holidayCount, rate: slip.rateHoliday },
]
export const planTotal = (plan) => plan.totalNet || plan.basicNet + plan.extraNet

/**
 * What a payslip needs to agree with the calendar, by the web's own rule:
 * 'redo' when it was drawn on another pay type or basic, 'recount' when only the
 * birthdays moved, null when it agrees.
 */
export function payslipFix(slip, plan) {
  if (!slip || !plan) return null
  if (slip.payType !== 'birthday_plan' || slip.basicNet !== plan.basicNet) return 'redo'
  const moved =
    slip.regularCount !== plan.extraRegular ||
    slip.sundayCount !== plan.extraSunday ||
    slip.holidayCount !== plan.extraHoliday ||
    slip.eventsCount !== (plan.birthdays?.length ?? slip.eventsCount)
  return moved ? 'recount' : null
}

/**
 * Brings a payslip in line. A redo replaces it, keeping the extra and the notes;
 * bonus and deduction lines go with the old one, so ask before calling.
 */
export async function fixPayslip(slip, fix) {
  if (fix === 'recount') return updatePayslip(slip.id, { recomputeBase: true })
  await deletePayslip(slip.id)
  return createPayslip({
    userId: slip.userId,
    year: slip.year,
    month: slip.month,
    extra: slip.extra,
    extraNote: slip.extraNote ?? null,
    notes: slip.notes ?? null,
  })
}
