import { useEffect, useMemo, useRef, useState } from 'react'
import { getBusinessReport, getMonthlyExpenses, getProductProfitReport, getStockReport } from '../api/reports'
import { formatCurrency, formatPercent, formatQuantity } from '../utils/format'
import { usePullRefresh } from '../lib/refresh'
import { partiesWithShare, sum } from '../lib/allocation'
import { toast } from '../lib/toast'
import { confirmLeave } from '../lib/unsaved'
import Header, { BarButton } from '../components/Header'
import BillsPanel, { categoryLabel } from '../components/BillsPanel'
import StockSheet from '../components/StockSheet'
import { stockChanged } from '../lib/lowStock'
import Icon from '../components/Icon'
import MonthlyBars from '../components/MonthlyBars'
import { FlowLegend, MoneyFlow, PartyProfitSheet, PartyRow, realTotals } from '../components/PartyProfit'
import { Button, Callout, EmptyState, ErrorState, MonthBar, Row, SearchField, Section, Segmented, Sheet, SkeletonList } from '../components/ui'
import { Bar, Figures, Headline, OptionChips, PeriodChips, periodCaption, periodRange } from '../components/reportKit'
import { color, font, radius, size } from '../theme'

const TABS = [
  { key: 'money', label: 'Money' },
  { key: 'expenses', label: 'Expenses' },
  { key: 'months', label: 'Months' },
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
  const [period, setPeriod] = useState('month')
  const [stockFilter, setStockFilter] = useState('all')
  const now = new Date()
  const thisMonth = { year: now.getFullYear(), month: now.getMonth() + 1 }
  const [billMonth, setBillMonth] = useState(thisMonth) // the month open in Expenses
  const [addingTo, setAddingTo] = useState(null) // { year, month } while adding expenses
  const [low, setLow] = useState(null)
  const [refreshKey, setRefreshKey] = useState(0)

  // What is running out, said up front on every tab but Stock itself and Expenses.
  useEffect(() => {
    getStockReport()
      .then((r) => setLow((r?.products ?? []).filter((p) => p.isActive !== false && (p.quantityOnHand <= 0 || p.isLowStock))))
      .catch(() => setLow(null))
  }, [refreshKey])
  usePullRefresh(() => setRefreshKey((k) => k + 1))
  const moneyChanged = () => setRefreshKey((k) => k + 1)

  return (
    <div>
      <Header
        title="Reports"
        right={
          <BarButton label="Add expense" onClick={() => confirmLeave() && setAddingTo(tab === 'expenses' ? billMonth : thisMonth)}>
            <Icon name="plus" size={26} strokeWidth={2.2} />
          </BarButton>
        }
      />
      <div className="enter" style={styles.container}>
        <Segmented options={TABS} columns={3} value={tab} onChange={(t) => confirmLeave() && setTab(t)} />

        {low?.length > 0 && tab !== 'stock' && tab !== 'expenses' && (
          <button
            type="button"
            className="pressable"
            style={styles.low}
            onClick={() => {
              if (!confirmLeave()) return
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

        {!['stock', 'months', 'expenses'].includes(tab) && <PeriodChips value={period} onChange={setPeriod} />}

        <div style={styles.stack}>
          {tab === 'money' && <MoneyTab period={period} refreshKey={refreshKey} onAdd={() => setAddingTo(thisMonth)} onOpen={() => {
            setBillMonth(thisMonth)
            setTab('expenses')
          }} />}
          {tab === 'expenses' && <ExpensesTab shown={billMonth} setShown={setBillMonth} refreshKey={refreshKey} onAdd={() => confirmLeave() && setAddingTo(billMonth)} onChanged={moneyChanged} />}
          {tab === 'months' && <MonthsTab refreshKey={refreshKey} onChanged={moneyChanged} />}
          {tab === 'parties' && <PartiesTab period={period} refreshKey={refreshKey} />}
          {tab === 'stock' && (
            <StockTab
              refreshKey={refreshKey}
              show={stockFilter}
              setShow={setStockFilter}
              onChanged={() => {
                setRefreshKey((k) => k + 1)
                stockChanged()
              }}
            />
          )}
          {tab === 'products' && <ProductsTab period={period} refreshKey={refreshKey} />}
        </div>
      </div>

      {addingTo && (
        <Sheet
          title={`Expenses for ${monthLabel(addingTo, thisMonth.year)}`}
          subtitle="Drinks and snacks go in under Stock, so they are not counted twice."
          onClose={() => confirmLeave() && setAddingTo(null)}
        >
          <BillsPanel year={addingTo.year} month={addingTo.month} startAdding onChanged={moneyChanged} />
        </Sheet>
      )}
    </div>
  )
}

/**
 * Shared fetch plumbing, so every tab loads and fails the same way. A new
 * `refreshKey` reads the figures again behind the ones on screen.
 */
function useReport(fetcher, deps = [], refreshKey = 0) {
  const [state, setState] = useState({ data: null, error: null, isLoading: true })
  const latest = useRef(0)
  const seen = useRef(refreshKey)

  function read(isQuiet) {
    const n = ++latest.current // an answer for a period already left is dropped
    if (!isQuiet) setState((s) => ({ ...s, isLoading: true, error: null }))
    return fetcher()
      .then((data) => n === latest.current && setState({ data, error: null, isLoading: false }))
      .catch((err) => {
        if (n !== latest.current) return
        if (isQuiet) toast(err.message)
        setState((s) => (isQuiet && s.data ? { ...s, isLoading: false } : { data: null, error: err.message, isLoading: false }))
      })
  }
  const load = () => read(false)

  useEffect(() => {
    load()
  }, deps) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (seen.current === refreshKey) return
    seen.current = refreshKey
    read(true)
  }, [refreshKey]) // eslint-disable-line react-hooks/exhaustive-deps
  return { ...state, reload: load }
}

// The business report is shared by Money and Parties; `to` runs to the end of
// the day so a party on the last evening of the period is inside it.
const businessFor = (period) => {
  const [from, to] = periodRange(period)
  return getBusinessReport(from, `${to}T23:59:59`)
}

/* ── Money ─────────────────────────────────────────────────────────────────── */

function MoneyTab({ period, refreshKey, onAdd, onOpen }) {
  const { data, error, isLoading, reload } = useReport(() => businessFor(period), [period], refreshKey)

  if (isLoading) return <SkeletonList count={4} />
  if (error) return <ErrorState message={error} onRetry={reload} />
  if (!data) return null

  const loss = data.netProfit < 0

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
      <div>
        <Headline label={loss ? 'Real loss' : 'Real profit'} value={formatCurrency(data.netProfit)} tone={loss ? color.danger : color.success} />
        <MoneyFlow revenue={data.revenue} costs={data.totalCost} bills={data.fixedExpenses} height={14} />
        <FlowLegend hasLoss={loss} />
        <p style={{ ...font.subhead, color: color.text, marginTop: 8 }}>
          {formatCurrency(data.revenue)} in, {formatCurrency(data.totalCost)} party costs, {formatCurrency(data.fixedExpenses)} rent, wages and bills
        </p>
        <p style={{ ...font.footnote, marginTop: 4 }}>
          {periodCaption(period)}
          {period !== 'last' && '. Parties still to come this month are counted.'}
        </p>
      </div>

      <ThisMonth refreshKey={refreshKey} onAdd={onAdd} onOpen={onOpen} />

      <Figures
        items={[
          { label: 'Parties', value: data.events ?? 'None' },
          { label: 'Real profit per party', value: data.events ? formatCurrency(data.netProfit / data.events) : 'None' },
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

/** This month's bills in one line, with the way to add one always in reach. */
function ThisMonth({ refreshKey, onAdd, onOpen }) {
  const now = new Date()
  const { data } = useReport(() => getMonthlyExpenses(now.getFullYear(), now.getMonth() + 1), [], refreshKey)
  const s = data?.summary
  const bills = data?.expenses ?? []
  return (
    <Section title={`${now.toLocaleDateString(undefined, { month: 'long' })} expenses`}>
      {data && (
        <div style={styles.itemTop}>
          <span style={{ flex: 1 }}>
            <span style={{ ...font.title2, display: 'block' }}>{formatCurrency(sum(bills, (b) => b.amount))}</span>
            <span style={font.footnote}>{bills.length ? `${bills.length} ${bills.length === 1 ? 'bill' : 'bills'}` : 'Nothing entered yet'}</span>
          </span>
          {s?.unpaidExpenses > 0 && (
            <span style={styles.end}>
              <span style={{ ...font.title2, display: 'block', color: color.warning }}>{formatCurrency(s.unpaidExpenses)}</span>
              <span style={font.footnote}>still to pay</span>
            </span>
          )}
        </div>
      )}
      {s?.fixedExpenses > 0 && (
        <p style={font.subhead}>
          {coverText(s)}
        </p>
      )}
      <Button full onClick={onAdd}>
        <Icon name="plus" size={20} strokeWidth={2.4} /> Add expense
      </Button>
      <Button full variant="ghost" size="small" onClick={onOpen}>
        See all bills
      </Button>
    </Section>
  )
}

/** "December", or "December 2025" outside the current year. */
const monthLabel = ({ year, month }, thisYear) =>
  new Date(year, month - 1, 1).toLocaleDateString(undefined, { month: 'long', ...(year === thisYear ? {} : { year: 'numeric' }) })

/** Whether the month's parties, the booked ones included, pay for its bills. */
function coverText(s) {
  const short = s.fixedExpenses - s.grossProfitBooked
  if (short > 0) return `${formatCurrency(short)} short${s.eventsUpcoming > 0 ? ', even with every booked party' : ''}.`
  return `Covered by the month’s parties, with ${formatCurrency(s.netProfitProjected)} ${s.eventsUpcoming > 0 ? 'expected to be ' : ''}left.`
}

/* ── Expenses ──────────────────────────────────────────────────────────────── */

/** One month's rent, wages and bills on a page of their own: see, tick, correct, add. */
function ExpensesTab({ shown, setShown, refreshKey, onAdd, onChanged }) {
  const now = new Date()
  const isNow = shown.year === now.getFullYear() && shown.month === now.getMonth() + 1
  const go = (d) => confirmLeave() && setShown({ year: d.getFullYear(), month: d.getMonth() + 1 })
  const step = (by) => go(new Date(shown.year, shown.month - 1 + by, 1))

  return (
    <>
      <MonthBar
        label={new Date(shown.year, shown.month - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
        hint={isNow ? null : 'Back to this month'}
        labelDisabled={isNow}
        onLabel={() => go(now)}
        onPrev={() => step(-1)}
        onNext={() => step(1)}
        prevLabel="Month before"
        nextLabel="Next month"
      />
      <BillsPanel
        key={`${shown.year}-${shown.month}`}
        year={shown.year}
        month={shown.month}
        refreshKey={refreshKey}
        onAdd={onAdd}
        onChanged={onChanged}
        top={(data) => <ExpensesTop data={data} onAdd={onAdd} />}
        bottom={(data) => <ExpenseTypes bills={data.expenses ?? []} />}
      />
    </>
  )
}

function ExpensesTop({ data, onAdd }) {
  const bills = data.expenses ?? []
  const total = sum(bills, (b) => b.amount)
  const unpaid = sum(bills.filter((b) => !b.isPaid), (b) => b.amount)
  return (
    <div style={{ ...styles.stack, marginBottom: 20 }}>
      <Headline label="Total expenses" value={formatCurrency(total)}>
        {total > 0 && data.summary ? coverText(data.summary) : null}
      </Headline>
      {total > 0 && (
        <Figures
          items={[
            { label: 'Paid', value: formatCurrency(total - unpaid) },
            { label: 'Still to pay', value: formatCurrency(unpaid), ink: unpaid > 0 ? color.warning : undefined },
          ]}
        />
      )}
      <Button full onClick={onAdd}>
        <Icon name="plus" size={20} strokeWidth={2.4} /> Add expense
      </Button>
    </div>
  )
}

/** What the month went on, largest first. */
function ExpenseTypes({ bills }) {
  const total = sum(bills, (b) => b.amount)
  const types = [...new Set(bills.map((b) => b.category))]
    .map((key) => ({ key, amount: sum(bills.filter((b) => b.category === key), (b) => b.amount) }))
    .sort((a, b) => b.amount - a.amount)
  if (types.length < 2) return null
  return (
    <div style={{ marginTop: 28 }}>
    <Section title="By type">
      {types.map((t) => (
        <div key={t.key}>
          <div style={styles.sliceHead}>
            <span style={font.body}>{categoryLabel(t.key)}</span>
            <span style={styles.sliceAmount}>{formatCurrency(t.amount)}</span>
          </div>
          <Bar pct={(t.amount / total) * 100} fill="var(--chart-bills)" />
        </div>
      ))}
    </Section>
    </div>
  )
}

/* ── Months ────────────────────────────────────────────────────────────────── */

function MonthsTab({ refreshKey, onChanged }) {
  const thisYear = new Date().getFullYear()
  const [year, setYear] = useState(thisYear)
  const { data, error, isLoading, reload } = useReport(() => getBusinessReport(`${year}-01-01`, `${year}-12-31T23:59:59`), [year], refreshKey)

  const months = data?.months ?? []
  const done = months.filter((m) => !m.isFuture)
  const real = sum(done, (m) => m.netProfit)
  const planned = months.filter((m) => m.isFuture && m.events > 0)
  const best = [...done].filter((m) => m.events > 0).sort((a, b) => b.netProfit - a.netProfit)[0]

  return (
    <>
      <MonthBar
        label={String(year)}
        hint={year === thisYear ? null : 'Back to this year'}
        labelDisabled={year === thisYear}
        onLabel={() => setYear(thisYear)}
        onPrev={() => setYear((y) => y - 1)}
        onNext={() => setYear((y) => Math.min(thisYear + 1, y + 1))}
        prevLabel="Year before"
        nextLabel="Next year"
      />
      {isLoading ? (
        <SkeletonList count={5} />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : (
        <>
          <Headline label={`Real profit in ${year}${year === thisYear ? ', this month included' : ''}`} value={formatCurrency(real)} tone={real < 0 ? color.danger : color.success}>
            {formatCurrency(sum(done, (m) => m.revenue))} in, {formatCurrency(sum(done, (m) => m.totalCost))} party costs,{' '}
            {formatCurrency(sum(done, (m) => m.fixedExpenses))} bills
          </Headline>
          <Figures
            items={[
              { label: 'Parties', value: sum(done, (m) => m.events) },
              { label: 'Best month', value: best ? new Date(best.year, best.month - 1, 1).toLocaleDateString(undefined, { month: 'long' }) : 'None' },
              ...(planned.length ? [{ label: 'Planned parties', value: sum(planned, (m) => m.events) }, { label: 'Planned, before bills', value: formatCurrency(sum(planned, (m) => m.profit)) }] : []),
            ]}
          />
          <MonthlyBars months={months} onChanged={onChanged} />
        </>
      )}
    </>
  )
}

/* ── Parties ───────────────────────────────────────────────────────────────── */

const SORTS = [
  { key: 'date', label: 'Newest' },
  { key: 'high', label: 'Most real profit' },
  { key: 'low', label: 'Least real profit' },
]

function PartiesTab({ period, refreshKey }) {
  const { data, error, isLoading, reload } = useReport(() => businessFor(period), [period], refreshKey)
  const [show, setShow] = useState('done')
  const [sort, setSort] = useState('date')
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(null)

  const all = useMemo(() => partiesWithShare(data), [data])
  const lists = {
    done: all.filter((p) => !p.isUpcoming),
    loss: all.filter((p) => !p.isUpcoming && p.realProfit < 0),
    next: all.filter((p) => p.isUpcoming),
  }

  if (isLoading) return <SkeletonList count={4} />
  if (error) return <ErrorState message={error} onRetry={reload} />
  if (all.length === 0) return <EmptyState icon="balloon" title="No parties in this period" detail="Try a longer period." />

  const list = lists[show]
  const totals = realTotals(list)
  const unrecorded = show === 'next' ? 0 : list.filter((p) => !p.hasProductsRecorded).length
  // Parties in a month without bills look better than they were.
  const noBills = [...new Set(list.filter((p) => p.month && !p.month.fixedExpenses).map((p) => p.month.label))]
  const q = query.trim().toLowerCase()
  const rows = list
    .filter((p) => !q || `${p.customer} ${p.tierName ?? ''}`.toLowerCase().includes(q))
    .sort((a, b) => {
      if (sort === 'high') return b.realProfit - a.realProfit
      if (sort === 'low') return a.realProfit - b.realProfit
      const byDate = new Date(b.eventDate ?? 0) - new Date(a.eventDate ?? 0)
      return show === 'next' ? -byDate : byDate
    })

  return (
    <>
      <OptionChips
        label="Which parties"
        options={[
          { key: 'done', label: 'Done', count: lists.done.length },
          { key: 'loss', label: 'Made a loss', count: lists.loss.length, alert: lists.loss.length > 0 },
          { key: 'next', label: 'To come', count: lists.next.length },
        ]}
        value={show}
        onChange={setShow}
      />

      {list.length === 0 ? (
        <EmptyState
          icon="balloon"
          title={show === 'loss' ? 'No party made a loss' : show === 'next' ? 'Nothing more is booked' : 'No party has been held yet'}
          detail={show === 'loss' ? 'Every party covered its costs and its share of the bills.' : undefined}
        />
      ) : (
        <>
          <div>
            <Headline
              label={`${show === 'next' ? 'Expected real profit' : 'Real profit'} from ${list.length} ${list.length === 1 ? 'party' : 'parties'}`}
              value={formatCurrency(totals.real)}
              tone={totals.real < 0 ? color.danger : show === 'next' ? undefined : color.success}
            />
            <MoneyFlow revenue={totals.revenue} costs={totals.costs} bills={totals.bills} height={14} faded={show === 'next'} />
            <FlowLegend hasLoss={totals.real < 0 || lists.loss.length > 0} />
            <p style={{ ...font.footnote, marginTop: 8 }}>
              {formatCurrency(totals.real / list.length)} a party. Each one carries an equal share of its month’s rent, wages and bills.
            </p>
          </div>

          {(unrecorded > 0 || noBills.length > 0) && (
            <Callout tone="warning">
              <p style={{ ...font.subhead, color: color.text }}>
                {unrecorded > 0 && `${unrecorded} ${unrecorded === 1 ? 'party has' : 'parties have'} no food recorded. `}
                {noBills.length > 0 && `No bills are entered for ${noBills.join(', ')}. `}
                The real profit is lower than shown.
              </p>
            </Callout>
          )}

          <SearchField value={query} onChange={setQuery} placeholder="Search customer or package" />
          <OptionChips label="Sort" options={SORTS} value={sort} onChange={setSort} />
          {rows.length === 0 && <EmptyState icon="search" title="No match" detail={`No party matches “${query.trim()}”.`} />}
          <div className="cell-list bleed">
            {rows.map((p) => (
              <PartyRow key={p.bookingId} party={p} onClick={() => setOpen(p)} />
            ))}
          </div>
        </>
      )}
      {open && <PartyProfitSheet party={open} onClose={() => setOpen(null)} />}
    </>
  )
}

/* ── Stock ─────────────────────────────────────────────────────────────────── */

const rankOf = (p) => (p.quantityOnHand <= 0 ? 'out' : p.isLowStock ? 'low' : 'ok')

function StockTab({ show, setShow, refreshKey, onChanged }) {
  const { data, error, isLoading, reload } = useReport(() => getStockReport(), [], refreshKey)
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

function ProductsTab({ period, refreshKey }) {
  const [from, to] = periodRange(period)
  const { data, error, isLoading, reload } = useReport(() => getProductProfitReport(from, to), [period], refreshKey)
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
