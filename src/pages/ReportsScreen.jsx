import { useEffect, useMemo, useState } from 'react'
import { getBusinessReport, getProductProfitReport, getStockReport } from '../api/reports'
import { formatCurrency, formatDate, formatPercent, formatQuantity } from '../utils/format'
import { usePullRefresh } from '../lib/refresh'
import { toast } from '../lib/toast'
import Header, { BarButton } from '../components/Header'
import BillsPanel from '../components/BillsPanel'
import StockSheet from '../components/StockSheet'
import { stockChanged } from '../lib/lowStock'
import Icon from '../components/Icon'
import MonthlyBars from '../components/MonthlyBars'
import { Callout, EmptyState, ErrorState, Row, SearchField, Section, Segmented, Sheet, SkeletonList } from '../components/ui'
import { Bar, Figures, Headline, OptionChips, PeriodChips, periodCaption, periodRange } from '../components/reportKit'
import { color, font, radius, size } from '../theme'

const TABS = [
  { key: 'money', label: 'Money' },
  { key: 'parties', label: 'Parties' },
  { key: 'stock', label: 'Stock' },
  { key: 'products', label: 'Products' },
]

/**
 * The owner's screens. Every endpoint behind them is Admin-only server-side, so
 * an operator would get a 403 here — which is why the tab is never rendered for
 * them at all. The role check in App.jsx is the fence; this is the garden.
 */
export default function ReportsScreen() {
  const [tab, setTab] = useState('money')
  // One period for every tab that has one, so switching tabs never silently
  // changes the window being looked at. Stock is a snapshot and ignores it.
  const [period, setPeriod] = useState('year')
  const [stockFilter, setStockFilter] = useState('all')
  const [isAddingBill, setIsAddingBill] = useState(false)
  const [low, setLow] = useState(null)
  const [refreshKey, setRefreshKey] = useState(0)

  // What is running out, said up front on every tab but Stock itself.
  useEffect(() => {
    getStockReport()
      .then((r) => setLow((r?.products ?? []).filter((p) => p.isActive !== false && (p.quantityOnHand <= 0 || p.isLowStock))))
      .catch(() => setLow(null))
  }, [refreshKey])
  usePullRefresh(() => setRefreshKey((k) => k + 1))

  const now = new Date()
  const monthName = now.toLocaleDateString(undefined, { month: 'long' })

  return (
    <div>
      <Header
        title="Reports"
        right={
          <BarButton label="Add expense" onClick={() => setIsAddingBill(true)}>
            <Icon name="plus" size={26} strokeWidth={2.2} />
          </BarButton>
        }
      />
      <div className="enter" style={styles.container}>
        <Segmented options={TABS} value={tab} onChange={setTab} />

        {low?.length > 0 && tab !== 'stock' && (
          <button
            type="button"
            className="pressable"
            style={styles.low}
            onClick={() => {
              setStockFilter('needs')
              setTab('stock')
            }}
          >
            <Icon name="exclamation" size={20} strokeWidth={2} style={{ color: color.warning }} />
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={styles.lowTitle}>
                {low.length} {low.length === 1 ? 'product is' : 'products are'} running low
              </span>
              <span style={styles.lowList}>{low.map((p) => p.name).join(', ')}</span>
            </span>
            <Icon name="chevronRight" size={16} strokeWidth={2.2} style={{ color: color.warning }} />
          </button>
        )}

        {tab !== 'stock' && <PeriodChips value={period} onChange={setPeriod} />}

        <div style={styles.stack}>
          {tab === 'money' && <MoneyTab period={period} />}
          {tab === 'parties' && <PartiesTab period={period} />}
          {tab === 'stock' && (
            <StockTab
              show={stockFilter}
              setShow={setStockFilter}
              onChanged={() => {
                setRefreshKey((k) => k + 1)
                stockChanged()
              }}
            />
          )}
          {tab === 'products' && <ProductsTab period={period} />}
        </div>
      </div>

      {isAddingBill && (
        <Sheet
          title={`Bills for ${monthName}`}
          subtitle="Add an expense, or tick a bill paid."
          onClose={() => setIsAddingBill(false)}
        >
          <BillsPanel year={now.getFullYear()} month={now.getMonth() + 1} startAdding />
        </Sheet>
      )}
    </div>
  )
}

/** Shared fetch plumbing, so every tab loads and fails the same way. */
function useReport(fetcher, deps = []) {
  const [state, setState] = useState({ data: null, error: null, isLoading: true })

  function load() {
    setState((s) => ({ ...s, isLoading: true, error: null }))
    fetcher()
      .then((data) => setState({ data, error: null, isLoading: false }))
      .catch((err) => setState({ data: null, error: err.message, isLoading: false }))
  }

  // Pulling down loads again behind the figures, which stay if that fails.
  usePullRefresh(() =>
    fetcher()
      .then((data) => setState({ data, error: null, isLoading: false }))
      .catch((err) => toast(err.message)),
  )

  useEffect(load, deps) // eslint-disable-line react-hooks/exhaustive-deps
  return { ...state, reload: load }
}

// The business report is shared by Money and Parties; `to` runs to the end of
// the day so a party on the last evening of the period is inside it.
const businessFor = (period) => {
  const [from, to] = periodRange(period)
  return getBusinessReport(from, `${to}T23:59:59`)
}

/* ── Money ─────────────────────────────────────────────────────────────────── */

function MoneyTab({ period }) {
  const { data, error, isLoading, reload } = useReport(() => businessFor(period), [period])

  if (isLoading) return <SkeletonList count={4} />
  if (error) return <ErrorState message={error} onRetry={reload} />
  if (!data) return null

  const loss = data.profit < 0
  const months = data.months ?? []

  // The five largest costs by name; anything beyond folds into Other.
  const slices = [...(data.costBreakdown ?? [])].sort((a, b) => b.amount - a.amount)
  const shown = slices.slice(0, 5)
  const rest = slices.slice(5)
  if (rest.length) {
    shown.push({
      label: 'Other',
      amount: rest.reduce((s, x) => s + x.amount, 0),
      percent: rest.reduce((s, x) => s + x.percent, 0),
    })
  }

  return (
    <>
      <Headline
        label={loss ? 'Loss from completed parties' : 'Profit from completed parties'}
        value={formatCurrency(data.profit)}
        tone={loss ? color.danger : undefined}
        share={data.marginPercent}
        caption={periodCaption(period)}
      >
        {formatCurrency(data.revenue)} in, {formatCurrency(data.totalCost)} out
      </Headline>

      <Figures
        items={[
          { label: 'Parties', value: data.events ?? 'None' },
          { label: 'Profit per party', value: formatCurrency(data.avgProfitPerEvent) },
          { label: 'Kids per party', value: oneDecimal(data.avgKidsPerEvent) },
          { label: 'Profit per kid', value: formatCurrency(data.avgProfitPerKid) },
        ]}
      />

      {/* A report that quietly lies is worse than no report. */}
      {data.dataQuality?.length > 0 && (
        <Section title="Check these figures">
          {data.dataQuality.map((issue, i) => (
            <Callout key={i} tone={issue.severity === 'critical' ? 'danger' : issue.severity === 'warning' ? 'warning' : 'slate'}>
              <p style={font.headline}>
                {issue.title} ({issue.count})
              </p>
              <p style={{ ...font.subhead, color: color.text }}>{issue.detail}</p>
              <p style={{ ...font.subhead, color: color.text, fontWeight: 600, marginTop: 6 }}>{issue.action}</p>
            </Callout>
          ))}
        </Section>
      )}

      {/* Fixed costs belong to no party, so they only show up here. */}
      {data.fixedExpenses > 0 && (
        <Section title="What is left after the bills">
          <Row label="Profit from parties" value={formatCurrency(data.profit)} />
          <Row label="Rent, wages & bills" value={formatCurrency(-data.fixedExpenses)} />
          <Row
            label="Net profit"
            value={formatCurrency(data.netProfit)}
            bold
            color={data.netProfit >= 0 ? color.success : color.danger}
          />
        </Section>
      )}

      {months.length > 0 && (
        <Section title="Month by month" footer="Tap a month for its bills, food cost and net profit.">
          <MonthlyBars months={months} />
        </Section>
      )}

      {shown.length > 0 && (
        <Section title="What the cost is made of">
          {shown.map((slice) => (
            <div key={slice.label}>
              <div style={styles.sliceHead}>
                <span style={font.body}>{slice.label}</span>
                <span style={styles.sliceAmount}>
                  {formatCurrency(slice.amount)} <span style={styles.slicePct}>{formatPercent(slice.percent)}</span>
                </span>
              </div>
              <Bar pct={slice.percent} fill="var(--chart-cost)" />
            </div>
          ))}
        </Section>
      )}

      <Section title="Booked ahead">
        <Row label="Parties" value={data.pipelineEvents ?? 0} />
        <Row label="Revenue" value={formatCurrency(data.pipelineRevenue)} />
        <Row label="Profit" value={formatCurrency(data.pipelineProfit)} />
      </Section>

      <Section title="Cash & stock">
        <Row label="Paid to suppliers" value={formatCurrency(data.purchaseSpend)} />
        <Row label="Stock on hand" value={formatCurrency(data.stockValue)} />
        <Row
          label="Written off"
          value={formatCurrency(data.writeOffValue)}
          color={data.writeOffValue > 0 ? color.danger : undefined}
        />
      </Section>
    </>
  )
}

const oneDecimal = (n) =>
  n == null ? 'None' : Number(n).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

/* ── Parties ───────────────────────────────────────────────────────────────── */

const SORTS = [
  { key: 'date', label: 'Newest' },
  { key: 'profit', label: 'Most profit' },
  { key: 'margin', label: 'Best margin' },
  { key: 'low', label: 'Lowest margin' },
]

function PartiesTab({ period }) {
  const { data, error, isLoading, reload } = useReport(() => businessFor(period), [period])
  const [sort, setSort] = useState('date')
  const [query, setQuery] = useState('')

  const birthdays = useMemo(() => {
    const q = query.trim().toLowerCase()
    return [...(data?.birthdays ?? [])]
      .filter((b) => !q || `${b.customer} ${b.tierName ?? ''}`.toLowerCase().includes(q))
      .sort((a, b) => {
        if (sort === 'profit') return b.profit - a.profit
        if (sort === 'margin') return b.marginPercent - a.marginPercent
        if (sort === 'low') return a.marginPercent - b.marginPercent
        return new Date(b.eventDate ?? 0) - new Date(a.eventDate ?? 0)
      })
  }, [data, sort, query])

  if (isLoading) return <SkeletonList count={4} />
  if (error) return <ErrorState message={error} onRetry={reload} />

  const all = data?.birthdays ?? []
  if (all.length === 0) {
    return (
      <EmptyState
        icon="balloon"
        title="No parties in this period"
        detail="Profit per party appears here once a booking’s date has passed. Try a longer period."
      />
    )
  }

  const totalProfit = all.reduce((s, b) => s + b.profit, 0)
  const avgMargin = all.reduce((s, b) => s + b.marginPercent, 0) / all.length
  const unrecorded = all.filter((b) => !b.hasProductsRecorded).length

  return (
    <>
      <Headline
        label={`Profit from ${all.length} ${all.length === 1 ? 'party' : 'parties'}`}
        value={formatCurrency(totalProfit)}
        tone={totalProfit < 0 ? color.danger : undefined}
        share={avgMargin}
        shareLabel="average margin"
        caption={periodCaption(period)}
      />
      {unrecorded > 0 && (
        <Callout tone="warning">
          <p style={{ ...font.subhead, color: color.text }}>
            {unrecorded} {unrecorded === 1 ? 'party has' : 'parties have'} no food recorded, so the real profit is lower.
          </p>
        </Callout>
      )}

      <SearchField value={query} onChange={setQuery} placeholder="Search customer or package" />
      <OptionChips label="Sort" options={SORTS} value={sort} onChange={setSort} />

      {birthdays.length === 0 && (
        <EmptyState icon="search" title="No match" detail={`No party matches “${query.trim()}”.`} />
      )}

      <div className="cell-list">
        {birthdays.map((b) => (
          <div key={b.bookingId} className="lazy" style={styles.party}>
            <div style={styles.itemTop}>
              <div style={{ minWidth: 0, flex: 1 }}>
                <p style={font.headline}>{b.customer}</p>
                <p style={font.footnote}>
                  {formatDate(b.eventDate)} · {b.tierName ?? 'No package'} · {b.kids} kids
                </p>
              </div>
              <div style={styles.end}>
                <p style={{ ...font.headline, color: b.profit >= 0 ? color.success : color.danger }}>{formatCurrency(b.profit)}</p>
                <p style={font.footnote}>{formatPercent(b.marginPercent)} margin</p>
              </div>
            </div>
            <p style={styles.partyLine}>
              {formatCurrency(b.revenue)} in, {formatCurrency(b.totalCost)} out, {formatCurrency(b.profitPerKid)} per kid
            </p>
            {/* Without recorded food and drink the profit above is overstated, so
                the row says it rather than letting it read as fact. */}
            {!b.hasProductsRecorded && (
              <p style={styles.partyWarn}>No food or drink recorded, so this profit is too high.</p>
            )}
          </div>
        ))}
      </div>
    </>
  )
}

/* ── Stock ─────────────────────────────────────────────────────────────────── */

const rankOf = (p) => (p.quantityOnHand <= 0 ? 'out' : p.isLowStock ? 'low' : 'ok')

function StockTab({ show, setShow, onChanged }) {
  const { data, error, isLoading, reload } = useReport(() => getStockReport())
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState(null)

  if (isLoading) return <SkeletonList count={4} />
  if (error) return <ErrorState message={error} onRetry={reload} />
  if (!data) return null

  const products = data.products ?? []
  // Counted from the same list the tiles filter, so a tile's number always
  // matches the rows it shows.
  const outCount = products.filter((p) => rankOf(p) === 'out').length
  const lowCount = products.filter((p) => rankOf(p) === 'low').length
  const okCount = products.filter((p) => rankOf(p) === 'ok').length
  const q = query.trim().toLowerCase()

  // Trouble first: out of stock, then low, then everything else.
  const order = { out: 0, low: 1, ok: 2 }
  const list = products
    // 'needs' is what the low-stock card opens: everything to reorder, out or low.
    .filter((p) => show === 'all' || rankOf(p) === show || (show === 'needs' && rankOf(p) !== 'ok'))
    .filter((p) => !q || `${p.name} ${p.categoryName ?? ''}`.toLowerCase().includes(q))
    .sort((a, b) => order[rankOf(a)] - order[rankOf(b)] || b.stockValue - a.stockValue)

  // The counts are the filters: tap one to see only those.
  const filters = [
    { key: 'all', label: 'All', count: products.length },
    { key: 'needs', label: 'To reorder', count: outCount + lowCount, alert: outCount + lowCount > 0 },
    { key: 'out', label: 'Out of stock', count: outCount, alert: outCount > 0 },
    { key: 'low', label: 'Running low', count: lowCount, alert: lowCount > 0 },
    { key: 'ok', label: 'In stock', count: okCount },
  ]

  return (
    <>
      <Headline
        label="Stock on hand"
        value={formatCurrency(data.totalStockValue)}
        caption={`${products.length} products tracked, right now`}
      />

      <SearchField value={query} onChange={setQuery} placeholder="Search products" />
      <OptionChips label="Filter stock" options={filters} value={show} onChange={setShow} />
      <p style={font.footnote}>Tap a product to record a delivery or a stock count.</p>

      {list.length === 0 && (
        <EmptyState icon="box" title="Nothing here" detail={q ? `No product matches “${query.trim()}”.` : undefined} />
      )}
      <div className="cell-list bleed">
        {list.map((p) => {
          const rank = rankOf(p)
          return (
            <button key={p.id} type="button" className="cell-button" style={styles.stockRow} onClick={() => setEditing(p)}>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ ...font.body, display: 'block', fontWeight: 500 }}>{p.name}</span>
                <span style={{ ...font.footnote, display: 'block' }}>
                  {p.categoryName ?? 'Uncategorised'} · {formatCurrency(p.stockValue)}
                </span>
              </span>
              <span style={styles.end}>
                <span style={{ ...font.headline, display: 'block' }}>{formatQuantity(p.quantityOnHand, p.baseUnit)}</span>
                {rank !== 'ok' && (
                  <span style={{ ...styles.rank, color: rank === 'out' ? color.danger : color.warning }}>
                    {rank === 'out' ? 'Out of stock' : 'Running low'}
                  </span>
                )}
              </span>
            </button>
          )
        })}
      </div>

      {editing && (
        <StockSheet
          product={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            reload()
            onChanged?.()
          }}
        />
      )}
    </>
  )
}

/* ── Products ──────────────────────────────────────────────────────────────── */

const PRODUCT_SORTS = [
  { key: 'profit', label: 'Most profit' },
  { key: 'revenue', label: 'Best sellers' },
  { key: 'low', label: 'Lowest profit' },
]

function ProductsTab({ period }) {
  const [from, to] = periodRange(period)
  const { data, error, isLoading, reload } = useReport(() => getProductProfitReport(from, to), [period])
  const [sort, setSort] = useState('profit')
  const [query, setQuery] = useState('')

  if (isLoading) return <SkeletonList count={3} />
  if (error) return <ErrorState message={error} onRetry={reload} />
  if (!data) return null

  const q = query.trim().toLowerCase()
  const products = [...(data.products ?? [])]
    .filter((p) => !q || p.productName.toLowerCase().includes(q))
    .sort((a, b) => (sort === 'revenue' ? b.revenue - a.revenue : sort === 'low' ? a.profit - b.profit : b.profit - a.profit))

  return (
    <>
      <Headline
        label="Gross margin on what sold"
        value={formatCurrency(data.profit)}
        tone={data.profit < 0 ? color.danger : undefined}
        share={data.marginPercent}
        caption={periodCaption(period)}
      >
        {formatCurrency(data.revenue)} sold, {formatCurrency(data.cogs)} cost
      </Headline>

      <div>
        <Figures
          items={[
            { label: 'Paid to suppliers', value: formatCurrency(data.purchaseSpend) },
            {
              label: 'Written off',
              value: formatCurrency(data.writeOffValue),
              ink: data.writeOffValue > 0 ? color.danger : undefined,
            },
          ]}
        />
        <p style={font.footnote}>Restocking is cash out, not a cost of what sold. Stock can outlive the month.</p>
      </div>

      <SearchField value={query} onChange={setQuery} placeholder="Search products" />
      <OptionChips label="Sort" options={PRODUCT_SORTS} value={sort} onChange={setSort} />

      {products.length === 0 && (
        <EmptyState
          icon="tag"
          title={q ? 'No match' : 'Nothing was sold in this period'}
          detail={q ? `No product matches “${query.trim()}”.` : undefined}
        />
      )}
      <div className="cell-list">
        {products.map((p) => (
          <div key={p.productId} style={{ ...styles.itemTop, padding: '12px 0' }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ ...font.body, fontWeight: 500 }}>{p.productName}</p>
              <p style={font.footnote}>
                {formatQuantity(p.quantitySold, p.baseUnit)} sold for {formatCurrency(p.revenue)}
              </p>
            </div>
            <div style={styles.end}>
              <p style={{ ...font.headline, color: p.profit >= 0 ? color.success : color.danger }}>{formatCurrency(p.profit)}</p>
              <p style={font.footnote}>{formatCurrency(p.cogs)} cost</p>
            </div>
          </div>
        ))}
      </div>
    </>
  )
}

const styles = {
  container: { padding: '4px 16px 0', display: 'flex', flexDirection: 'column', gap: 16 },
  stack: { display: 'flex', flexDirection: 'column', gap: 20 },

  low: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    width: '100%',
    minHeight: 60,
    padding: '10px 14px',
    border: 'none',
    borderRadius: radius.lg,
    background: color.warningSoft,
    color: color.text,
    textAlign: 'left',
  },
  lowTitle: { ...font.headline, display: 'block' },
  lowList: { ...font.footnote, display: 'block', color: color.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },

  sliceHead: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, marginBottom: 6 },
  sliceAmount: { fontSize: size.callout, fontWeight: 600, flexShrink: 0 },
  slicePct: { color: color.muted, fontWeight: 400 },

  itemTop: { display: 'flex', alignItems: 'flex-start', gap: 12 },
  end: { textAlign: 'right', flexShrink: 0 },
  party: { padding: '12px 0', containIntrinsicSize: 'auto 88px' },
  partyLine: { ...font.footnote, marginTop: 4 },
  partyWarn: { ...font.footnote, color: color.warning, fontWeight: 600, marginTop: 2 },

  stockRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    width: '100%',
    minHeight: 64,
    padding: '10px 16px',
    background: 'transparent',
    border: 'none',
    textAlign: 'left',
    color: color.text,
  },
  rank: { ...font.footnote, display: 'block', fontWeight: 600 },
}
