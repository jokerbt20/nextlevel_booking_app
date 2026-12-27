import { useState } from 'react'
import { formatCurrency, formatPercent } from '../utils/format'
import { color, font, radius, size } from '../theme'
import MonthDetailSheet from './MonthDetailSheet'
import { Button } from './ui'

/**
 * Twelve months of trading as one row per month: cost and profit stacked to the
 * month's revenue, every row on the same scale.
 *
 * Rows rather than columns because a phone is tall and narrow. Cost and profit
 * share one axis (both are MKD), so the stack is honest; there is deliberately
 * no second scale anywhere on this screen. Profit is the same green as every
 * other profit in the app, cost is neutral, and a loss is red and says "Loss".
 *
 * Future months are pipeline, not earnings. They are drawn hatched and called
 * "planned" so they can never be misread as money already made.
 */
const HATCH = 'repeating-linear-gradient(135deg, color-mix(in srgb, var(--bg) 55%, transparent) 0 3px, transparent 3px 6px)'

const isEmpty = (m) => !m.events && !m.unconfirmedEvents && !m.revenue && !m.totalCost

export default function MonthlyBars({ months }) {
  // The month whose detail sheet is open. Every month opens, planned ones too:
  // their bills are already known even when the parties have not happened.
  const [open, setOpen] = useState(null)
  const [showEmpty, setShowEmpty] = useState(false)

  const all = months ?? []
  if (all.length === 0) return null
  const empty = all.filter(isEmpty).length
  // With nothing but empty months there is nothing to fold them behind.
  const rows = showEmpty || empty === all.length ? all : all.filter((m) => !isEmpty(m))

  // One scale for every row, so bar lengths are comparable down the column.
  const max = Math.max(...all.map((m) => Math.max(m.revenue, m.totalCost)), 1)

  return (
    <div>
      <div style={styles.legend}>
        <LegendItem fill="var(--chart-cost)" label="Cost" />
        <LegendItem fill="var(--chart-profit)" label="Profit" />
        <LegendItem fill={color.muted} hatched label="Planned" />
      </div>

      <div className="cell-list bleed">
        {rows.map((m) => {
          const isLoss = m.profit < 0
          const hatch = m.isFuture ? HATCH : undefined
          const costPct = (Math.min(m.totalCost, max) / max) * 100
          const profitPct = isLoss ? 0 : (Math.max(0, m.profit) / max) * 100
          return (
            <button
              key={`${m.year}-${m.month}`}
              type="button"
              className="cell-button"
              style={styles.row}
              onClick={() => setOpen(m)}
              aria-label={`${m.label}: open the month`}
            >
              <span style={styles.line}>
                <span style={font.headline}>
                  {m.label}
                  {m.isFuture && <span style={styles.planned}> planned</span>}
                </span>
                <span style={{ ...font.headline, whiteSpace: 'nowrap' }}>{formatCurrency(m.revenue)}</span>
              </span>
              <span style={styles.track}>
                {costPct > 0 && (
                  <span
                    className="grow"
                    style={{
                      ...styles.seg,
                      width: `${costPct}%`,
                      backgroundColor: isLoss ? color.danger : 'var(--chart-cost)',
                      backgroundImage: hatch,
                    }}
                  />
                )}
                {profitPct > 0 && (
                  <span className="grow" style={{ ...styles.seg, width: `${profitPct}%`, backgroundColor: 'var(--chart-profit)', backgroundImage: hatch }} />
                )}
              </span>
              <span style={styles.line}>
                <span style={font.footnote}>
                  {m.events} {m.events === 1 ? 'party' : 'parties'}
                  {m.unconfirmedEvents > 0 ? `, ${m.unconfirmedEvents} unconfirmed` : ''}
                </span>
                <span style={{ ...font.footnote, color: isLoss ? color.danger : color.muted }}>
                  {isLoss ? 'Loss' : 'Profit'} {formatCurrency(m.profit)} ({formatPercent(m.marginPercent)})
                </span>
              </span>
            </button>
          )
        })}
      </div>

      {empty > 0 && empty < all.length && (
        <Button variant="ghost" size="small" full onClick={() => setShowEmpty((v) => !v)}>
          {showEmpty ? 'Hide months with no parties' : `Show ${empty} ${empty === 1 ? 'month' : 'months'} with no parties`}
        </Button>
      )}

      {open && <MonthDetailSheet month={open} onClose={() => setOpen(null)} />}
    </div>
  )
}

function LegendItem({ fill, hatched, label }) {
  return (
    <span style={styles.legendItem}>
      <span style={{ ...styles.swatch, backgroundColor: fill, backgroundImage: hatched ? HATCH : undefined }} />
      {label}
    </span>
  )
}

const styles = {
  legend: { display: 'flex', gap: 16, marginBottom: 4, flexWrap: 'wrap' },
  legendItem: { display: 'flex', alignItems: 'center', gap: 6, ...font.footnote },
  swatch: { width: 12, height: 12, borderRadius: 3 },
  row: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    width: '100%',
    padding: '12px 16px',
    textAlign: 'left',
    background: 'transparent',
    border: 'none',
    color: color.text,
  },
  line: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
  planned: { fontSize: size.small, fontWeight: 400, color: color.muted },
  // A gap between the two fills keeps them from reading as one.
  track: { display: 'flex', gap: 2, height: 8, background: 'var(--track)', borderRadius: radius.pill, overflow: 'hidden' },
  seg: { display: 'block', height: '100%', flexShrink: 0 },
}
