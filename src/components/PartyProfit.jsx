import { useEffect, useState } from 'react'
import { getBookingProfit, getBusinessReport } from '../api/reports'
import { flowText, partiesWithShare, sum } from '../lib/allocation'
import { formatCurrency, formatDate, formatLongDate, formatQuantity, formatTime } from '../utils/format'
import { color, font, radius } from '../theme'
import { Callout, ErrorState, Sheet, SkeletonList } from './ui'

const inkOf = (n) => (n < 0 ? color.danger : color.success)
const monthName = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { month: 'long' }) : 'the month')

/**
 * Where the money that came in went: party costs, a share of the bills, and what
 * was kept. When the costs are larger than the income, the part nobody paid for
 * is red, so a loss looks like one.
 */
export function MoneyFlow({ revenue, costs, bills, max, height = 10, faded }) {
  const spent = Math.max(0, costs) + Math.max(0, bills)
  const whole = Math.max(max ?? 0, revenue, spent, 1)
  const paidCosts = Math.min(costs, revenue)
  const paidBills = Math.min(bills, Math.max(0, revenue - costs))
  const parts = [
    ['var(--chart-cost)', paidCosts],
    ['var(--chart-bills)', paidBills],
    [color.danger, Math.max(0, spent - revenue)],
    ['var(--chart-profit)', Math.max(0, revenue - spent)],
  ]
  return (
    <span style={{ ...styles.flow, height, ...(height > 10 ? { marginTop: 10 } : {}), ...(faded ? { opacity: 0.5 } : {}) }} aria-hidden="true">
      {parts.map(([fill, value]) => value > 0 && <span key={fill} className="grow" style={{ width: `${(value / whole) * 100}%`, background: fill }} />)}
    </span>
  )
}

export function FlowLegend({ hasLoss }) {
  const items = [['var(--chart-cost)', 'Party costs'], ['var(--chart-bills)', 'Bills'], ['var(--chart-profit)', 'Real profit']]
  if (hasLoss) items.push([color.danger, 'Not covered'])
  return (
    <div style={styles.legend}>
      {items.map(([fill, label]) => (
        <span key={label} style={styles.legendItem}>
          <span style={{ ...styles.swatch, background: fill }} /> {label}
        </span>
      ))}
    </div>
  )
}

/** One party in a list. Its real profit is the largest thing on the row. */
export function PartyRow({ party: p, onClick }) {
  return (
    <button type="button" className="cell-button lazy" style={styles.party} onClick={onClick}>
      <span style={styles.partyTop}>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ ...font.headline, display: 'block' }}>{p.customer}</span>
          <span style={{ ...font.footnote, display: 'block' }}>
            {formatDate(p.eventDate)} · {p.tierName ?? 'No package'} · {p.kids} kids
          </span>
        </span>
        <span style={styles.end}>
          <span style={{ ...font.title2, display: 'block', color: p.isUpcoming ? color.text : inkOf(p.realProfit) }}>{formatCurrency(p.realProfit)}</span>
          <span style={font.footnote}>{p.isUpcoming ? 'expected' : p.realProfit < 0 ? 'loss' : `${Math.round(p.realMargin)}% kept`}</span>
        </span>
      </span>
      <MoneyFlow revenue={p.revenue} costs={p.totalCost} bills={p.share} faded={p.isUpcoming} />
      <span style={font.footnote}>
        {flowText(p.revenue, p.totalCost, p.share)}
      </span>
      {/* Without recorded food and drink the figure is overstated, so the row says it. */}
      {!p.hasProductsRecorded && !p.isUpcoming && <span style={styles.warn}>No food or drink recorded, so this is too high.</span>}
    </button>
  )
}

const SOURCES = [['addon', 'Ordered with the booking'], ['kids-pizza', 'Kids’ pizzas'], ['recorded', 'Recorded on the day']]

/**
 * One party's real profit, step by step. Opened from a report the row already has
 * its share of the bills; opened from a booking, the month is fetched for it.
 */
export function PartyProfitSheet({ party, onClose }) {
  const [state, setState] = useState({ data: null, row: null, error: null })

  async function load() {
    setState({ data: null, row: null, error: null })
    try {
      const [data, row] = await Promise.all([getBookingProfit(party.bookingId), party.share != null ? party : rowFor(party)])
      setState({ data, row, error: null })
    } catch (err) {
      setState({ data: null, row: null, error: err.message })
    }
  }
  useEffect(() => {
    load()
  }, [party.bookingId]) // eslint-disable-line react-hooks/exhaustive-deps

  const { data, row, error } = state
  const time = formatTime(party.eventDate)
  const subtitle = `${formatLongDate(party.eventDate)}${time ? `, ${time}` : ''}`
  if (!data) {
    return (
      <Sheet title={party.customer} subtitle={subtitle} onClose={onClose}>
        {error ? <ErrorState message={error} onRetry={load} /> : <SkeletonList count={4} />}
      </Sheet>
    )
  }

  const share = row?.share ?? 0
  const real = data.profit - share
  const month = monthName(party.eventDate)
  const categories = new Map()
  for (const l of data.costLines) {
    const key = l.categoryName || 'Other'
    categories.set(key, (categories.get(key) ?? 0) + l.totalCost)
  }
  const isFree = data.costLines.some((l) => l.unitCost <= 0)

  return (
    <Sheet title={party.customer} subtitle={subtitle} onClose={onClose}>
      <div style={styles.stack}>
        <div>
          <p style={{ ...font.subhead, fontWeight: 600 }}>{row?.isUpcoming ? 'Expected real profit' : 'Real profit'}</p>
          <p style={{ ...font.display, color: inkOf(real) }}>{formatCurrency(real)}</p>
          <MoneyFlow revenue={data.totalRevenue} costs={data.totalCost} bills={share} height={14} />
          <FlowLegend hasLoss={real < 0} />
        </div>

        {real < 0 && (
          <Callout tone="danger">
            <p style={{ ...font.subhead, color: color.text }}>
              This party did not cover its share of {month}. It needed {formatCurrency(-real)} more.
            </p>
          </Callout>
        )}
        {share === 0 && (
          <Callout tone="warning">
            <p style={{ ...font.subhead, color: color.text }}>No bills are entered for {month}, so nothing is taken off for rent and wages.</p>
          </Callout>
        )}
        {!data.hasConsumption && !row?.isUpcoming && (
          <Callout tone="warning">
            <p style={{ ...font.subhead, color: color.text }}>Nothing was recorded as used on the day, so this profit is probably too high.</p>
          </Callout>
        )}

        <div className="cell-list">
          <MoneyLine label="Package" value={data.packageRevenue} />
          <MoneyLine label="Extras" value={data.extraRevenue} />
          <MoneyLine label="Money in" value={data.totalRevenue} strong />
          {[...categories].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([name, v]) => (
            <MoneyLine key={name} label={name} value={-v} />
          ))}
          {data.tierCost > 0 && <MoneyLine label="Package cost" value={-data.tierCost} />}
          <MoneyLine label="Profit before bills" value={data.profit} strong />
          <MoneyLine
            label={`Share of ${month}’s bills`}
            note={row?.month?.events > 0 ? `${formatCurrency(row.month.fixedExpenses)} over ${row.month.events} parties` : null}
            value={-share}
          />
          <MoneyLine label="Real profit" value={real} strong ink={inkOf(real)} />
        </div>

        {SOURCES.map(([source, label]) => {
          const lines = data.costLines.filter((l) => l.source === source)
          if (!lines.length) return null
          return (
            <div key={source}>
              <p style={{ ...font.headline, marginBottom: 2 }}>{label}</p>
              <div className="cell-list">
                {lines.map((l, i) => (
                  <MoneyLine
                    key={i}
                    label={l.productName}
                    note={`${formatQuantity(l.quantity, l.baseUnit)} × ${formatCurrency(l.unitCost)}${l.revenue > 0 ? `, sold for ${formatCurrency(l.revenue)}` : ''}`}
                    value={l.totalCost}
                  />
                ))}
              </div>
            </div>
          )
        })}
        {isFree && <p style={{ ...font.footnote, color: color.warning }}>Some items have no cost set, so they count as free here.</p>}
      </div>
    </Sheet>
  )
}

/** The party's row out of its own month's report. Null when it has no date. */
async function rowFor({ bookingId, eventDate }) {
  if (!eventDate) return null
  const [y, m] = eventDate.slice(0, 7).split('-').map(Number)
  const last = new Date(y, m, 0).getDate()
  const report = await getBusinessReport(`${eventDate.slice(0, 7)}-01`, `${eventDate.slice(0, 7)}-${last}T23:59:59`)
  return partiesWithShare(report).find((p) => p.bookingId === bookingId) ?? null
}

export function MoneyLine({ label, note, value, strong, ink }) {
  return (
    <div style={styles.line}>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ ...(strong ? font.headline : font.body), display: 'block', ...(strong ? {} : { color: color.muted }) }}>{label}</span>
        {note && <span style={font.footnote}>{note}</span>}
      </span>
      <span style={{ ...(strong ? font.headline : font.body), whiteSpace: 'nowrap', ...(ink ? { color: ink, fontWeight: 700 } : {}) }}>{formatCurrency(value)}</span>
    </div>
  )
}

/** Totals of a list of parties, said once above it. */
export function realTotals(parties) {
  return {
    revenue: sum(parties, (p) => p.revenue),
    costs: sum(parties, (p) => p.totalCost),
    bills: sum(parties, (p) => p.share),
    real: sum(parties, (p) => p.realProfit),
  }
}


const styles = {
  flow: { display: 'flex', gap: 2, width: '100%', overflow: 'hidden', borderRadius: radius.pill, background: 'var(--track)' },
  legend: { display: 'flex', flexWrap: 'wrap', gap: '4px 16px', marginTop: 8 },
  legendItem: { display: 'inline-flex', alignItems: 'center', gap: 6, ...font.footnote },
  swatch: { width: 12, height: 12, borderRadius: 3 },
  party: { display: 'flex', flexDirection: 'column', gap: 8, width: '100%', padding: '14px 16px', background: 'transparent', border: 'none', textAlign: 'left', color: color.text, containIntrinsicSize: 'auto 104px' },
  partyTop: { display: 'flex', alignItems: 'flex-start', gap: 12 },
  end: { textAlign: 'right', flexShrink: 0 },
  warn: { ...font.footnote, color: color.warning, fontWeight: 600 },
  stack: { display: 'flex', flexDirection: 'column', gap: 18 },
  line: { display: 'flex', alignItems: 'baseline', gap: 12, padding: '10px 0' },
}
