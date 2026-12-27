import { useEffect, useState } from 'react'
import {
  addExpense,
  deleteExpense,
  generateMonthExpenses,
  getExpenseTemplates,
  getMonthlyExpenses,
  setExpensePaid,
  updateExpense,
} from '../api/reports'
import { formatCurrency } from '../utils/format'
import { toast } from '../lib/toast'
import { useUnsaved } from '../lib/unsaved'
import { color, font, radius, size, tint } from '../theme'
import Icon from './Icon'
import { Badge, Button, Chip, ChipRow, Field, InlineError, Input, Segmented, SkeletonList } from './ui'

/** The server's five categories, in the words the owner uses. */
export const EXPENSE_CATEGORIES = [
  { key: 'rent', label: 'Rent', icon: 'home', hue: tint.purple },
  { key: 'salary', label: 'Wages', icon: 'people', hue: tint.cyan },
  { key: 'utilities', label: 'Bills', icon: 'bolt', hue: tint.gold },
  { key: 'loan', label: 'Loan', icon: 'bank', hue: tint.pink },
  { key: 'other', label: 'Other', icon: 'tag', hue: tint.lime },
]
export const categoryLabel = (key) => EXPENSE_CATEGORIES.find((c) => c.key === key)?.label ?? 'Other'

/**
 * A month's bills, to act on rather than just read: tick one paid, tap one to
 * correct it, add one in a few taps, or bring in the standing list (rent, wages, …).
 *
 * Adding stays inside the panel instead of opening a second sheet, because the
 * panel itself often lives inside one. On a page of its own, `onAdd` opens that sheet
 * instead, `top` and `bottom` draw the month's totals and a new `refreshKey` reads the list again.
 */
export default function BillsPanel({ year, month, onChanged, startAdding = false, onAdd, top, bottom, refreshKey }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const [isAdding, setIsAdding] = useState(startAdding)
  const [editing, setEditing] = useState(null) // the bill being corrected
  const [templates, setTemplates] = useState([])
  const [isFilling, setIsFilling] = useState(false)

  function load() {
    return getMonthlyExpenses(year, month)
      .then((d) => {
        setData(d)
        setError(null)
      })
      .catch((err) => setError(err.message))
  }

  useEffect(() => {
    getExpenseTemplates()
      .then((list) => setTemplates(list ?? []))
      .catch(() => {})
  }, [])

  useEffect(() => {
    setData(null)
    load()
  }, [year, month]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (data) load()
  }, [refreshKey]) // eslint-disable-line react-hooks/exhaustive-deps

  async function togglePaid(bill) {
    setBusyId(bill.id)
    setError(null)
    try {
      await setExpensePaid(bill.id, !bill.isPaid)
      await load()
      onChanged?.()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyId(null)
    }
  }

  async function fillFromList() {
    setIsFilling(true)
    setError(null)
    try {
      setData(await generateMonthExpenses(year, month))
      onChanged?.()
    } catch (err) {
      setError(err.message)
    } finally {
      setIsFilling(false)
    }
  }

  if (!data && !error) return <SkeletonList count={3} />

  const bills = data?.expenses ?? []
  const total = bills.reduce((s, b) => s + Number(b.amount || 0), 0)
  const unpaid = bills.filter((b) => !b.isPaid).reduce((s, b) => s + Number(b.amount || 0), 0)

  // The server takes each usual bill once a month, so only the rest are offered.
  const missing = templates.filter((t) => !bills.some((b) => b.templateId === t.id))

  async function saved() {
    setEditing(null)
    await load()
    onChanged?.()
  }

  const form = isAdding && (
    <BillForm
      year={year}
      month={month}
      templates={missing}
      onCancel={startAdding ? null : () => setIsAdding(false)}
      onSaved={saved}
    />
  )

  return (
    <div>
      {/* Opened to add something: the form is what they came for, so it goes first. */}
      {startAdding && form}
      <InlineError style={{ marginBottom: 12 }}>{error}</InlineError>
      {data && top?.(data)}

      {bills.length === 0 && !isAdding && <p style={{ ...font.subhead, marginBottom: 12 }}>No bills entered for this month yet.</p>}
      {data && missing.length > 0 && (
        <div style={styles.fill}>
          <p style={{ ...font.subhead, flex: 1, color: color.text }}>
            {missing.length} usual {missing.length === 1 ? 'bill is' : 'bills are'} not in this month yet.
          </p>
          <Button variant="quiet" size="small" disabled={isFilling} onClick={fillFromList}>
            {isFilling ? 'Adding…' : 'Add all'}
          </Button>
        </div>
      )}

      {bills.length > 0 && (
        <div className="cell-list">
          {bills.map((b) => editing === b.id ? (
            <BillForm key={b.id} bill={b} onCancel={() => setEditing(null)} onSaved={saved} />
          ) : (
            <div key={b.id} style={styles.row}>
              {/* The circle is the whole point of the row: one tap and it is paid. */}
              <button
                type="button"
                aria-label={b.isPaid ? `Mark ${b.name} unpaid` : `Mark ${b.name} paid`}
                aria-pressed={b.isPaid}
                disabled={busyId === b.id}
                onClick={() => togglePaid(b)}
                style={styles.checkTap}
              >
                <span key={String(b.isPaid)} className={b.isPaid ? 'pop' : undefined} style={{ ...styles.check, ...(b.isPaid ? styles.checkOn : {}) }}>
                  {b.isPaid && <Icon name="check" size={15} strokeWidth={3} />}
                </span>
              </button>
              <button type="button" style={styles.open} onClick={() => setEditing(b.id)} aria-label={`Change ${b.name}`}>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ ...styles.name, ...(b.isPaid ? { color: color.muted } : {}) }}>{b.name}</span>
                <span style={font.footnote}>
                  {categoryLabel(b.category)}
                  {b.dueDay ? `, due\u00a0on\u00a0day\u00a0${b.dueDay}` : ''}
                </span>
              </span>
              {b.isOverdue ? (
                <Badge tone="danger">Late</Badge>
              ) : (
                !b.isPaid && <Badge tone="warning">Unpaid</Badge>
              )}
              <span style={styles.amount}>{formatCurrency(b.amount)}</span>
              </button>
            </div>
          ))}
          <div style={{ ...styles.row, minHeight: 40 }}>
            <span style={{ flex: 1, ...font.headline }}>Total</span>
            {unpaid > 0 && <span style={{ ...font.footnote, color: color.warning }}>{formatCurrency(unpaid)} unpaid</span>}
            <span style={{ ...styles.amount, fontWeight: 700 }}>{formatCurrency(total)}</span>
          </div>
        </div>
      )}

      {data && bottom?.(data)}
      {!startAdding && form}
      {!isAdding && !onAdd && (
        <Button variant="tinted" full onClick={() => setIsAdding(true)} style={{ marginTop: 12 }}>
          <Icon name="plus" size={18} strokeWidth={2.4} /> Add expense
        </Button>
      )}
    </div>
  )
}

const toAmount = (text) => Number(String(text).trim().replace(',', '.'))

/**
 * One bill, new or being corrected. A usual bill is one tap; anything else is an
 * amount and a type, and the name may stay empty. After saving a new one the form
 * empties and stays, because bills are entered several at a time.
 */
function BillForm({ bill, year, month, templates = [], onCancel, onSaved }) {
  const blank = { templateId: null, name: '', category: 'utilities', amount: '', isPaid: true }
  const start = bill ? { ...blank, name: bill.name, category: bill.category, amount: String(bill.amount) } : blank
  const [draft, setDraft] = useState(start)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState(null)
  const set = (patch) => {
    setError(null)
    setDraft((d) => ({ ...d, ...patch }))
  }
  const value = toAmount(draft.amount)

  useUnsaved(!!draft.amount && draft.amount !== start.amount)

  function pickTemplate(t) {
    if (draft.templateId === t.id) return setDraft(start)
    set({ templateId: t.id, name: t.name, category: t.category, amount: t.defaultAmount > 0 ? String(t.defaultAmount) : '' })
  }

  async function save(e) {
    e.preventDefault()
    if (!(value > 0)) return setError('Enter the amount.')
    const name = draft.name.trim() || (draft.category === 'other' ? '' : categoryLabel(draft.category))
    if (!name) return setError('What was it for? Give it a name.')
    setIsSaving(true)
    setError(null)
    try {
      if (bill) await updateExpense(bill.id, { name, category: draft.category, amount: value })
      else await addExpense({ year, month, name, category: draft.category, amount: value, templateId: draft.templateId ?? undefined, isPaid: draft.isPaid })
      toast(bill ? `${name} changed` : `${name}, ${formatCurrency(value)} added`, 'success')
      setDraft({ ...blank, category: draft.category, isPaid: draft.isPaid })
      await onSaved()
    } catch (err) {
      setError(err.message)
    }
    setIsSaving(false)
  }

  async function remove() {
    if (!confirm(`Remove ${bill.name} from this month? The month’s real profit changes with it.`)) return
    setIsSaving(true)
    try {
      await deleteExpense(bill.id)
      toast(`${bill.name} removed`, 'success')
      await onSaved()
    } catch (err) {
      setError(err.message)
      setIsSaving(false)
    }
  }

  return (
    <form onSubmit={save} style={styles.form}>
      {templates.length > 0 && (
        <Field label="Usual bills">
          <ChipRow>
            {templates.map((t) => (
              <Chip key={t.id} active={draft.templateId === t.id} onClick={() => pickTemplate(t)}>
                {t.name}
              </Chip>
            ))}
          </ChipRow>
        </Field>
      )}

      <Field label="Amount (MKD)">
        <Input inputMode="decimal" enterKeyHint="done" value={draft.amount} placeholder="0" style={styles.bigAmount} onChange={(e) => set({ amount: e.target.value })} />
      </Field>

      <Field label="Type">
        <div style={styles.types}>
          {EXPENSE_CATEGORIES.map((c) => {
            const isOn = draft.category === c.key
            return (
              <button
                key={c.key}
                type="button"
                className="pressable"
                aria-pressed={isOn}
                style={{ ...styles.type, ...(isOn ? { background: `color-mix(in srgb, ${c.hue} 22%, transparent)`, boxShadow: `inset 0 0 0 2px ${c.hue}` } : {}) }}
                onClick={() => set({ category: c.key, templateId: null })}
              >
                <Icon name={c.icon} size={22} strokeWidth={2} style={{ color: c.hue }} />
                <span>{c.label}</span>
              </button>
            )
          })}
        </div>
      </Field>

      <Field label={draft.category === 'other' ? 'What for' : 'What for (optional)'}>
        <Input
          value={draft.name}
          placeholder={draft.category === 'utilities' ? 'Electricity, water, internet…' : draft.category === 'other' ? 'Repair, cleaning, advert…' : categoryLabel(draft.category)}
          onChange={(e) => set({ name: e.target.value, ...(bill ? {} : { templateId: null }) })}
        />
      </Field>

      {!bill && (
        <Segmented
          options={[{ key: 'paid', label: 'Already paid' }, { key: 'open', label: 'Still to pay' }]}
          value={draft.isPaid ? 'paid' : 'open'}
          onChange={(k) => set({ isPaid: k === 'paid' })}
        />
      )}

      <InlineError>{error}</InlineError>

      <Button type="submit" full disabled={isSaving}>
        {isSaving ? 'Saving…' : bill ? 'Save changes' : value > 0 ? `Add ${formatCurrency(value)}` : 'Add expense'}
      </Button>
      {(onCancel || bill) && (
        <div style={{ display: 'flex', gap: 8 }}>
          <Button type="button" variant="ghost" style={{ flex: 1 }} disabled={isSaving} onClick={onCancel}>Cancel</Button>
          {bill && <Button type="button" variant="danger" style={{ flex: 1 }} disabled={isSaving} onClick={remove}>Remove</Button>}
        </div>
      )}
    </form>
  )
}

const styles = {
  fill: { display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px 10px 16px', marginBottom: 12, borderRadius: radius.md, background: color.warningSoft },
  open: { flex: 1, minWidth: 0, minHeight: 48, display: 'flex', alignItems: 'center', gap: 10, padding: 0, background: 'none', border: 'none', color: color.text, textAlign: 'left' },
  types: { display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8 },
  type: { display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 68, padding: 0, border: 'none', borderRadius: radius.md, background: color.surfaceMuted, color: color.text, fontSize: size.small, fontWeight: 600 },
  bigAmount: { fontSize: size.heading, fontWeight: 700, minHeight: 60 },
  row: { display: 'flex', alignItems: 'center', gap: 10, minHeight: 60, padding: '8px 0' },
  // The target is the full 48 even though the circle drawn in it is smaller.
  checkTap: { width: 48, height: 48, margin: '0 -6px 0 -11px', padding: 0, background: 'none', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  check: {
    width: 26,
    height: 26,
    borderRadius: radius.pill,
    flexShrink: 0,
    boxShadow: `inset 0 0 0 1.5px ${color.faint}`,
    color: color.onPrimary,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: { background: color.success, boxShadow: 'none' },
  name: { ...font.body, display: 'block', fontWeight: 500 },
  amount: { fontSize: size.callout, fontWeight: 600, flexShrink: 0 },
  form: { display: 'flex', flexDirection: 'column', gap: 16, padding: '4px 0 20px' },
}
