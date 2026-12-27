import { useState } from 'react'
import { flowText, shareOf } from '../lib/allocation'
import { formatCurrency } from '../utils/format'
import { color, font } from '../theme'
import MonthDetailSheet from './MonthDetailSheet'
import { FlowLegend, MoneyFlow } from './PartyProfit'
import { Button } from './ui'

const isEmpty = (m) => !m.events && !m.revenue && !m.totalCost && !m.fixedExpenses

/**
 * A year as one row per month, led by its real profit: what was left after party
 * costs, rent, wages and bills. Every bar is on the same scale. Months to come are
 * faded and say "planned", so they are never read as money already made.
 */
export default function MonthlyBars({ months, onChanged }) {
  const [open, setOpen] = useState(null) // index in `months`
  const [showEmpty, setShowEmpty] = useState(false)

  const empty = months.filter(isEmpty).length
  const rows = showEmpty || empty === months.length ? months : months.filter((m) => !isEmpty(m))
  const max = Math.max(...months.map((m) => Math.max(m.revenue, m.totalCost + m.fixedExpenses)), 1)

  return (
    <div>
      <FlowLegend hasLoss={months.some((m) => m.netProfit < 0)} />
      <div className="cell-list bleed" style={{ marginTop: 10 }}>
        {rows.map((m) => (
          <button
            key={`${m.year}-${m.month}`}
            type="button"
            className="cell-button"
            style={styles.row}
            onClick={() => setOpen(months.indexOf(m))}
          >
            <span style={styles.line}>
              <span>
                <span style={{ ...font.headline, display: 'block' }}>
                  {new Date(m.year, m.month - 1, 1).toLocaleDateString(undefined, { month: 'long' })}
                </span>
                <span style={font.footnote}>
                  {m.events} {m.events === 1 ? 'party' : 'parties'}
                  {m.unconfirmedEvents > 0 ? `, ${m.unconfirmedEvents} unconfirmed` : ''}
                  {m.isFuture ? ', planned' : ''}
                </span>
              </span>
              <span style={{ ...font.title2, whiteSpace: 'nowrap', color: m.netProfit < 0 ? color.danger : m.isFuture ? color.text : color.success }}>
                {formatCurrency(m.netProfit)}
              </span>
            </span>
            <MoneyFlow revenue={m.revenue} costs={m.totalCost} bills={m.fixedExpenses} max={max} faded={m.isFuture} />
            <span style={font.footnote}>
              {flowText(m.revenue, m.totalCost, m.fixedExpenses)}
              {m.events > 0 && m.fixedExpenses > 0 ? ` (${formatCurrency(shareOf(m))} a party)` : ''}
            </span>
            {m.events > 0 && !m.fixedExpenses && !m.isFuture && <span style={styles.warn}>No bills entered, so this is too high.</span>}
          </button>
        ))}
      </div>

      {empty > 0 && empty < months.length && (
        <Button variant="ghost" size="small" full onClick={() => setShowEmpty((v) => !v)}>
          {showEmpty ? 'Hide empty months' : `Show ${empty} empty ${empty === 1 ? 'month' : 'months'}`}
        </Button>
      )}

      {open != null && months[open] && (
        <MonthDetailSheet
          month={months[open]}
          onPrev={open > 0 ? () => setOpen(open - 1) : null}
          onNext={open < months.length - 1 ? () => setOpen(open + 1) : null}
          onChanged={onChanged}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  )
}

const styles = {
  row: { display: 'flex', flexDirection: 'column', gap: 8, width: '100%', padding: '14px 16px', textAlign: 'left', background: 'transparent', border: 'none', color: color.text },
  line: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
  warn: { ...font.footnote, color: color.warning, fontWeight: 600 },
}
