import { useEffect, useMemo, useState } from 'react'
import { getBusinessItems, getBusinessReport, getMonthlyExpenses } from '../api/reports'
import { partiesWithShare, shareOf } from '../lib/allocation'
import { confirmLeave } from '../lib/unsaved'
import { formatCurrency, formatQuantity } from '../utils/format'
import { color, font } from '../theme'
import BillsPanel from './BillsPanel'
import Icon from './Icon'
import { FlowLegend, MoneyFlow, MoneyLine, PartyProfitSheet, PartyRow } from './PartyProfit'
import { InlineError, Segmented, Sheet, SkeletonList } from './ui'

const pad2 = (n) => String(n).padStart(2, '0')

/**
 * One month opened up, like the web's month window: what it really made, each
 * party's part in it, the month's bills (to tick, add and correct), and the food.
 */
export default function MonthDetailSheet({ month: m, onPrev, onNext, onChanged, onClose }) {
  const [tab, setTab] = useState('summary')
  const [unpaid, setUnpaid] = useState(0)
  const [report, setReport] = useState(null)
  const [items, setItems] = useState(null)
  const [error, setError] = useState(null)
  const [party, setParty] = useState(null)

  const from = `${m.year}-${pad2(m.month)}-01`
  const to = `${m.year}-${pad2(m.month)}-${pad2(new Date(m.year, m.month, 0).getDate())}`
  const leave = (go) => () => confirmLeave() && go()

  useEffect(() => {
    let alive = true // stepping on before an answer arrives must not show it
    const keep = (set) => (v) => alive && set(v)
    const fail = (err) => alive && setError(err.message)
    setReport(null)
    setItems(null)
    setError(null)
    getMonthlyExpenses(m.year, m.month).then(keep((d) => setUnpaid(d.expenses.filter((b) => !b.isPaid).length))).catch(fail)
    getBusinessReport(from, `${to}T23:59:59`).then(keep(setReport)).catch(fail)
    getBusinessItems(from, to).then(keep(setItems)).catch(fail)
    return () => {
      alive = false
    }
  }, [m.year, m.month]) // eslint-disable-line react-hooks/exhaustive-deps

  // A bill moves every party's share, so both are read again behind the list.
  function billsChanged() {
    getMonthlyExpenses(m.year, m.month).then((d) => setUnpaid(d.expenses.filter((b) => !b.isPaid).length)).catch(() => {})
    getBusinessReport(from, `${to}T23:59:59`).then(setReport).catch(() => {})
    onChanged?.()
  }

  const parties = useMemo(() => partiesWithShare(report).sort((a, b) => b.realProfit - a.realProfit), [report])
  // Per-party item lines rather than the month's product list: only these carry
  // the food that comes with the package.
  const food = useMemo(() => {
    const map = new Map()
    for (const i of items ?? []) {
      const row = map.get(i.productName) ?? { name: i.productName, unit: i.baseUnit, quantity: 0, cost: 0, supplier: i.supplierName }
      row.quantity += Number(i.quantity) || 0
      row.cost += Number(i.totalCost) || 0
      map.set(i.productName, row)
    }
    return [...map.values()].sort((a, b) => b.cost - a.cost)
  }, [items])
  // The month's own figures, fresh once a bill was changed here.
  const now = report?.months?.find((x) => x.year === m.year && x.month === m.month) ?? m


  return (
    <Sheet
      title={new Date(m.year, m.month - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
      subtitle={`${m.events} ${m.events === 1 ? 'party' : 'parties'}${m.isFuture ? ', planned' : ''}`}
      onClose={leave(onClose)}
    >
      <div style={styles.steps}>
        <Step icon="chevronLeft" label="Earlier" onClick={onPrev && leave(onPrev)} />
        <Step icon="chevronRight" label="Later" onClick={onNext && leave(onNext)} />
      </div>
      <Segmented
        options={[
          { key: 'summary', label: 'Summary' },
          { key: 'parties', label: 'Parties' },
          { key: 'bills', label: `Bills${unpaid ? ` ${unpaid}` : ''}` },
          { key: 'food', label: 'Food' },
        ]}
        value={tab}
        onChange={(t) => confirmLeave() && setTab(t)}
        style={{ marginBottom: 14 }}
      />

      <InlineError style={{ marginBottom: 12 }}>{error}</InlineError>

      {tab === 'summary' && (
        <div>
          <p style={{ ...font.subhead, fontWeight: 600 }}>{m.isFuture ? 'Expected real profit' : 'Real profit'}</p>
          <p style={{ ...font.display, color: now.netProfit < 0 ? color.danger : color.success }}>{formatCurrency(now.netProfit)}</p>
          <MoneyFlow revenue={now.revenue} costs={now.totalCost} bills={now.fixedExpenses} height={14} />
          <FlowLegend hasLoss={now.netProfit < 0} />
          <div className="cell-list" style={{ marginTop: 14 }}>
            <MoneyLine label="Packages" value={now.packageRevenue} />
            <MoneyLine label="Extras" value={now.extraRevenue} />
            <MoneyLine label="Money in" value={now.revenue} strong />
            <MoneyLine label="Food & products" value={-now.productCost} />
            {now.directCost > 0 && <MoneyLine label="Package cost" value={-now.directCost} />}
            <MoneyLine label="Profit before bills" value={now.profit} strong />
            <MoneyLine label="Rent, wages & bills" note={shareOf(now) > 0 ? `${formatCurrency(shareOf(now))} for each party` : null} value={-now.fixedExpenses} />
            <MoneyLine label="Real profit" value={now.netProfit} strong ink={now.netProfit < 0 ? color.danger : color.success} />
          </div>
          {now.purchaseSpend > 0 && (
            <p style={{ ...font.footnote, marginTop: 10 }}>
              {formatCurrency(now.purchaseSpend)} was spent on stock deliveries this month. That is cash out, not
              the cost of these parties.
            </p>
          )}
        </div>
      )}

      {tab === 'parties' &&
        (!report ? (
          !error && <SkeletonList count={4} />
        ) : parties.length === 0 ? (
          <p style={font.subhead}>No parties in this month.</p>
        ) : (
          <div className="cell-list bleed">
            {parties.map((p) => (
              <PartyRow key={p.bookingId} party={p} onClick={() => setParty(p)} />
            ))}
          </div>
        ))}

      {tab === 'bills' && <BillsPanel key={from} year={m.year} month={m.month} onChanged={billsChanged} />}

      {tab === 'food' &&
        (!items ? (
          !error && <SkeletonList count={3} />
        ) : food.length === 0 ? (
          <p style={font.subhead}>No food recorded for this month&apos;s parties.</p>
        ) : (
          <div className="cell-list">
            {food.map((f) => (
              <MoneyLine key={f.name} label={f.name} note={`${formatQuantity(f.quantity, f.unit)}${f.supplier ? ` · ${f.supplier}` : ''}`} value={f.cost} />
            ))}
            <MoneyLine label="Food cost" value={food.reduce((s, f) => s + f.cost, 0)} strong />
          </div>
        ))}

      {party && <PartyProfitSheet party={party} onClose={() => setParty(null)} />}
    </Sheet>
  )
}

function Step({ icon, label, onClick }) {
  const arrow = <Icon name={icon} size={18} strokeWidth={2.2} />
  return (
    <button type="button" disabled={!onClick} onClick={onClick ?? undefined} style={{ ...styles.step, ...(onClick ? {} : { color: color.faint }) }}>
      {icon === 'chevronLeft' && arrow}
      {label}
      {icon === 'chevronRight' && arrow}
    </button>
  )
}

const styles = {
  steps: { display: 'flex', justifyContent: 'space-between', margin: '-8px -8px 4px' },
  step: { display: 'inline-flex', alignItems: 'center', gap: 4, minHeight: 44, padding: '0 8px', background: 'none', border: 'none', color: color.primary, fontSize: font.subhead.fontSize, fontWeight: 600 },
}
