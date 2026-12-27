import { useState } from 'react'
import { addPayslipLine, createPayslip, deletePayslip, deletePayslipLine, setPayslipPaid, updatePayslip } from '../api/payroll'
import { dayKind, fixPayslip, payTypeLabel, payslipFix, planExtras, planTotal, slipExtras } from '../lib/pay'
import { toast } from '../lib/toast'
import { confirmLeave, useUnsaved } from '../lib/unsaved'
import { formatCurrency, formatTime } from '../utils/format'
import { color, font, radius } from '../theme'
import Icon from './Icon'
import { Button, Callout, Field, Input, Row, Segmented, Sheet, Stepper } from './ui'

const dayOf = (iso) => new Date(iso).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })

/** One mark per birthday: grey ones the basic covers, then the extras by day. */
export function PlanStrip({ plan }) {
  const birthdays = plan.birthdays ?? []
  const left = Math.max(0, plan.included - birthdays.length)
  return (
    <div style={styles.strip} aria-hidden="true">
      {birthdays.map((b) => (
        <span key={b.bookingId} style={{ ...styles.mark, background: dayKind(b.kind).hue }} />
      ))}
      {Array.from({ length: left }, (_, i) => (
        <span key={i} style={{ ...styles.mark, boxShadow: `inset 0 0 0 1px ${color.border}` }} />
      ))}
    </div>
  )
}

/** Basic, then each kind of day: how many, at what rate, and what it comes to. */
function Breakdown({ basicNet, basicLabel, extras, total, gross }) {
  return (
    <div className="cell-list">
      <Line hue={color.faint} label={basicLabel} value={basicNet} />
      {extras.map((e) => (
        <Line
          key={e.key}
          hue={e.hue}
          label={e.label}
          sub={`${e.count} × ${formatCurrency(e.rate)}`}
          value={e.count * e.rate}
          muted={e.count === 0}
        />
      ))}
      <div style={styles.line}>
        <span style={{ ...font.headline, flex: 1 }}>Total neto</span>
        <span style={{ textAlign: 'right' }}>
          <span style={{ ...font.title3, display: 'block' }}>{formatCurrency(total)}</span>
          {gross > 0 && <span style={font.footnote}>{formatCurrency(gross)} bruto</span>}
        </span>
      </div>
    </div>
  )
}

function Line({ hue, label, sub, value, muted }) {
  return (
    <div style={{ ...styles.line, ...(muted ? { color: color.muted } : {}) }}>
      <span style={{ ...styles.dot, background: hue }} aria-hidden="true" />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block' }}>{label}</span>
        {sub && <span style={font.footnote}>{sub}</span>}
      </span>
      <span style={{ fontWeight: 600 }}>{formatCurrency(value)}</span>
    </div>
  )
}

function Birthdays({ list }) {
  if (!list?.length) return null
  return (
    <div>
      <p style={styles.heading}>Birthdays</p>
      <div className="cell-list">
        {list.map((b) => {
          const kind = dayKind(b.kind)
          return (
            <div key={b.bookingId} style={styles.line}>
              <span style={{ ...styles.dot, background: kind.hue }} aria-hidden="true" />
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block' }}>{b.kidName || 'Birthday'}</span>
                <span style={font.footnote}>
                  {dayOf(b.date)}, {formatTime(b.date)}
                  {b.holidayName ? ` · ${b.holidayName}` : ''}
                </span>
              </span>
              <span style={{ textAlign: 'right' }}>
                <span style={{ display: 'block', fontWeight: 600 }}>{b.amount > 0 ? `+${formatCurrency(b.amount)}` : ''}</span>
                <span style={font.footnote}>{kind.label}</span>
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** One person's month: what the pay rules make of it, and their payslip. */
export function PersonPaySheet({ person: p, slip, year, month, onClose, onOpenSlip, onChanged }) {
  const [busy, setBusy] = useState(false)
  const plan = p.plan
  const fix = payslipFix(slip, plan)

  async function run(work, done) {
    setBusy(true)
    try {
      const saved = await work()
      toast(done, 'success')
      onChanged()
      onOpenSlip(saved)
    } catch (err) {
      toast(err.message)
      onChanged() // a replacement may have got half way
      setBusy(false)
    }
  }
  function bringInLine() {
    if (
      fix === 'redo' &&
      !confirm(
        `Replace ${p.fullName}'s payslip of ${formatCurrency(slip.totalNet)} with a new one from the current pay rules?` +
          (slip.lines?.length ? ' Its bonuses and deductions are removed.' : ''),
      )
    )
      return
    run(() => fixPayslip(slip, fix), 'Payslip updated')
  }

  return (
    <Sheet
      title={p.fullName}
      subtitle={plan ? `The basic salary covers the first ${plan.included} birthdays. Each one after is paid by its day.` : 'Not on the birthday pay plan.'}
      onClose={onClose}
      footer={
        <div style={styles.footer}>
          {!slip ? (
            <Button full disabled={busy} onClick={() => run(() => createPayslip({ userId: p.userId, year, month }), 'Payslip created')}>
              {busy ? 'Saving…' : 'Create payslip'}
            </Button>
          ) : fix && !slip.isPaid ? (
            <>
              <Button full disabled={busy} onClick={bringInLine}>
                {busy ? 'Saving…' : `Update payslip to ${formatCurrency(planTotal(plan) + slip.extra + (fix === 'redo' ? 0 : slip.bonusTotal - slip.deductionTotal))}`}
              </Button>
              <Button full variant="ghost" disabled={busy} onClick={() => onOpenSlip(slip)}>Open the current one</Button>
            </>
          ) : (
            <Button full onClick={() => onOpenSlip(slip)}>Open payslip</Button>
          )}
        </div>
      }
    >
      <div style={styles.stack}>
        {slip && fix && (
          <Callout tone="warning">
            <p style={{ ...font.subhead, color: color.text }}>
              {slip.isPaid
                ? `Paid ${formatCurrency(slip.totalNet)} before the calendar changed. A paid payslip is left alone.`
                : `The payslip says ${formatCurrency(slip.totalNet)}. The calendar or the pay rules changed since.`}
            </p>
          </Callout>
        )}
        {plan && (
          <>
            <Breakdown
              basicNet={plan.basicNet}
              basicLabel={`Basic, ${plan.covered} of ${plan.included} birthdays`}
              extras={planExtras(plan)}
              total={planTotal(plan)}
              gross={plan.totalGross}
            />
            <Birthdays list={plan.birthdays} />
          </>
        )}
      </div>
    </Sheet>
  )
}

const toNumber = (text) => Number(String(text).trim().replace(',', '.')) || 0
const isAmount = (text) => /^\d*([.,]\d+)?$/.test(String(text).trim())
const asText = (n) => (n ? String(n) : '')

/** One payslip: hours or extra birthdays, the month's extra, bonuses, and paid. */
export function PayslipSheet({ slip: initial, onClose, onChanged }) {
  const [slip, setSlip] = useState(initial)
  const [draft, setDraft] = useState(() => draftOf(initial))
  const [line, setLine] = useState({ kind: 'bonus', label: '', amount: '' })
  const [busy, setBusy] = useState(false)

  const saved = draftOf(slip)
  const isDirty = Object.keys(saved).some((k) => String(saved[k]) !== String(draft[k]))
  useUnsaved(isDirty)
  const isPlan = slip.payType === 'birthday_plan'
  const set = (patch) => setDraft((d) => ({ ...d, ...patch }))
  const isValid = ['hours', 'events', 'baseNet', 'baseGross', 'extra'].every((k) => isAmount(draft[k]))

  function take(next, reset) {
    setSlip(next)
    if (reset) setDraft(draftOf(next))
    onChanged()
  }
  async function run(work, done, reset = true) {
    setBusy(true)
    try {
      take(await work(), reset)
      if (done) toast(done, 'success')
      return true
    } catch (err) {
      toast(err.message)
      return false
    } finally {
      setBusy(false)
    }
  }

  function save(recount) {
    const common = { extra: toNumber(draft.extra), extraNote: draft.extraNote.trim(), notes: draft.notes.trim() }
    if (isPlan) {
      return run(
        () =>
          updatePayslip(slip.id, {
            ...common,
            regularCount: recount ? null : draft.regular,
            sundayCount: recount ? null : draft.sunday,
            holidayCount: recount ? null : draft.holiday,
            recomputeBase: !!recount,
          }),
        'Payslip saved',
      )
    }
    // New hours mean new pay, unless the base was typed by hand, now or earlier.
    const typed = draft.baseNet !== saved.baseNet || draft.baseGross !== saved.baseGross
    const byHand = slip.baseNet !== slip.computedBaseNet || slip.baseGross !== slip.computedBaseGross
    const counted = draft.hours !== saved.hours || draft.events !== saved.events
    const recompute = !!recount || (counted && !typed && !byHand)
    return run(
      () =>
        updatePayslip(slip.id, {
          ...common,
          hours: toNumber(draft.hours),
          eventsCount: Math.round(toNumber(draft.events)),
          baseGross: recompute ? null : toNumber(draft.baseGross),
          baseNet: recompute ? null : toNumber(draft.baseNet),
          recomputeBase: recompute,
        }),
      'Payslip saved',
    )
  }

  async function addLine() {
    const ok = await run(
      () => addPayslipLine(slip.id, { kind: line.kind, label: line.label.trim(), amount: toNumber(line.amount) }),
      line.kind === 'bonus' ? 'Bonus added' : 'Deduction added',
      false,
    )
    if (ok) setLine({ kind: line.kind, label: '', amount: '' })
  }

  async function remove() {
    if (!confirm(`Remove ${slip.staffName}'s payslip? Its bonuses, deductions and wage bill go with it.`)) return
    setBusy(true)
    try {
      await deletePayslip(slip.id)
      onChanged()
      onClose()
      toast('Payslip removed', 'success')
    } catch (err) {
      toast(err.message)
      setBusy(false)
    }
  }

  return (
    <Sheet
      title={slip.staffName}
      subtitle={`${payTypeLabel(slip.payType)}, ${new Date(slip.year, slip.month - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}`}
      onClose={() => confirmLeave() && onClose()}
      footer={
        <div style={styles.footer}>
          <div style={styles.total}>
            <span style={{ ...font.subhead, color: slip.isPaid ? color.success : color.warning, fontWeight: 600 }}>
              {slip.isPaid ? `Paid${slip.paidOn ? ` ${dayOf(slip.paidOn)}` : ''}` : 'Not paid'}
            </span>
            <span style={{ textAlign: 'right' }}>
              <span style={{ ...font.title2, display: 'block' }}>{formatCurrency(slip.totalNet)}</span>
              <span style={font.footnote}>{formatCurrency(slip.totalGross)} bruto</span>
            </span>
          </div>
          {isDirty ? (
            <Button full disabled={busy || !isValid} onClick={() => save(false)}>
              {busy ? 'Saving…' : 'Save changes'}
            </Button>
          ) : slip.isPaid ? (
            <Button full variant="neutral" disabled={busy} onClick={() => run(() => setPayslipPaid(slip.id, false), 'No longer marked paid')}>
              Undo paid
            </Button>
          ) : (
            <Button full disabled={busy} onClick={() => run(() => setPayslipPaid(slip.id, true), 'Marked paid and added to bills')}>
              Mark as paid
            </Button>
          )}
        </div>
      }
    >
      <div style={styles.stack}>
        {isPlan ? (
          <>
            <Breakdown
              basicNet={slip.basicNet}
              basicLabel={`Basic, ${slip.coveredCount} of ${slip.includedBirthdays} birthdays`}
              extras={slipExtras(slip)}
              total={slip.baseNet}
              gross={slip.baseGross}
            />
            <div>
              <p style={styles.heading}>Correct the extra birthdays</p>
              {[['regular', 'Regular day'], ['sunday', 'Sunday'], ['holiday', 'Holiday']].map(([key, label]) => (
                <div key={key} className="ios-row" style={styles.count}>
                  <span style={{ ...styles.dot, background: dayKind(key).hue }} aria-hidden="true" />
                  <span style={{ flex: 1 }}>{label}</span>
                  <Stepper value={draft[key]} onChange={(n) => set({ [key]: n })} />
                </div>
              ))}
              <Button variant="ghost" disabled={busy || isDirty} onClick={() => save(true)}>
                Count again from the calendar ({slip.assignedEventCount})
              </Button>
            </div>
          </>
        ) : (
          <>
            {slip.payType === 'hourly' && (
              <Field label="Hours worked" hint={`${formatCurrency(slip.rateNet)} an hour`}>
                <Input icon="clock" inputMode="decimal" value={draft.hours} placeholder="0" invalid={!isAmount(draft.hours)} onChange={(e) => set({ hours: e.target.value })} />
              </Field>
            )}
            {slip.payType === 'per_event' && (
              <Field label="Birthdays worked" hint={`${slip.assignedEventCount} on the calendar, ${formatCurrency(slip.rateNet)} each`}>
                <Input icon="balloon" inputMode="numeric" value={draft.events} placeholder="0" invalid={!isAmount(draft.events)} onChange={(e) => set({ events: e.target.value })} />
              </Field>
            )}
            <div style={styles.pair}>
              <Field label="Base neto">
                <Input inputMode="decimal" value={draft.baseNet} placeholder="0" invalid={!isAmount(draft.baseNet)} onChange={(e) => set({ baseNet: e.target.value })} />
              </Field>
              <Field label="Base bruto">
                <Input inputMode="decimal" value={draft.baseGross} placeholder="0" invalid={!isAmount(draft.baseGross)} onChange={(e) => set({ baseGross: e.target.value })} />
              </Field>
            </div>
            {slip.baseNet !== slip.computedBaseNet && (
              <Button variant="ghost" disabled={busy} onClick={() => save(true)}>
                Use the rate instead: {formatCurrency(slip.computedBaseNet)}
              </Button>
            )}
          </>
        )}

        <div style={styles.pair}>
          <Field label="Extra this month">
            <Input inputMode="decimal" value={draft.extra} placeholder="0" invalid={!isAmount(draft.extra)} onChange={(e) => set({ extra: e.target.value })} />
          </Field>
          <Field label="What for">
            <Input value={draft.extraNote} placeholder="Two Saturdays" onChange={(e) => set({ extraNote: e.target.value })} />
          </Field>
        </div>
        <Field label="Notes">
          <Input value={draft.notes} onChange={(e) => set({ notes: e.target.value })} />
        </Field>

        <div>
          <p style={styles.heading}>Bonuses and deductions</p>
          {(slip.lines ?? []).map((l) => (
            <div key={l.id} className="ios-row" style={styles.count}>
              <span style={{ flex: 1, minWidth: 0 }}>{l.label}</span>
              <b style={{ color: l.kind === 'bonus' ? color.success : color.danger }}>
                {l.kind === 'bonus' ? '+' : '−'}{formatCurrency(l.amount)}
              </b>
              <button
                type="button"
                aria-label={`Remove ${l.label}`}
                disabled={busy}
                style={styles.remove}
                onClick={() => confirm(`Remove ${l.label}?`) && run(() => deletePayslipLine(l.id), 'Removed', false)}
              >
                <Icon name="xmark" size={18} strokeWidth={2.2} />
              </button>
            </div>
          ))}
          <div style={{ ...styles.stack, gap: 12, marginTop: 8 }}>
            <Segmented
              options={[{ key: 'bonus', label: 'Bonus' }, { key: 'deduction', label: 'Deduction' }]}
              value={line.kind}
              onChange={(kind) => setLine((l) => ({ ...l, kind }))}
            />
            <div style={styles.pair}>
              <Field label="Reason">
                <Input value={line.label} placeholder={line.kind === 'bonus' ? 'Busy weekend' : 'Advance'} onChange={(e) => setLine((l) => ({ ...l, label: e.target.value }))} />
              </Field>
              <Field label="Amount">
                <Input inputMode="decimal" value={line.amount} placeholder="0" onChange={(e) => setLine((l) => ({ ...l, amount: e.target.value }))} />
              </Field>
            </div>
            <Button
              variant="neutral"
              full
              disabled={busy || !line.label.trim() || !isAmount(line.amount) || !toNumber(line.amount)}
              onClick={addLine}
            >
              Add {line.kind}
            </Button>
          </div>
        </div>

        {isPlan && <Birthdays list={slip.birthdays} />}

        <div>
          <Row
            label="In the month's bills"
            value={slip.expenseId == null ? 'Not yet' : formatCurrency(slip.postedAmount)}
            color={slip.expenseId == null || slip.postedAmount !== slip.totalGross ? color.warning : color.success}
          />
          {!slip.isPaid && (
            <Button variant="danger" full disabled={busy} onClick={remove}>
              Remove payslip
            </Button>
          )}
        </div>
      </div>
    </Sheet>
  )
}

const draftOf = (s) => ({
  hours: asText(s.hours),
  events: asText(s.eventsCount),
  baseNet: asText(s.baseNet),
  baseGross: asText(s.baseGross),
  regular: s.regularCount ?? 0,
  sunday: s.sundayCount ?? 0,
  holiday: s.holidayCount ?? 0,
  extra: asText(s.extra),
  extraNote: s.extraNote ?? '',
  notes: s.notes ?? '',
})

const styles = {
  strip: { display: 'flex', flexWrap: 'wrap', gap: 3 },
  mark: { width: 8, height: 16, borderRadius: 3 },
  stack: { display: 'flex', flexDirection: 'column', gap: 18 },
  pair: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 },
  heading: { ...font.headline, marginBottom: 4 },
  line: { display: 'flex', alignItems: 'center', gap: 12, minHeight: 52, padding: '6px 0', ...font.body },
  count: { display: 'flex', alignItems: 'center', gap: 12, minHeight: 60, padding: '6px 0', ...font.body },
  dot: { width: 10, height: 10, borderRadius: radius.pill, flexShrink: 0 },
  remove: { width: 44, height: 44, marginRight: -12, display: 'flex', alignItems: 'center', justifyContent: 'center', border: 'none', background: 'none', color: color.muted },
  footer: { display: 'flex', flexDirection: 'column', gap: 6, marginTop: 12 },
  total: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
}
