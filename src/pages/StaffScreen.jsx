import { useEffect, useRef, useState } from 'react'
import { generatePayroll, getPayroll, postPayroll } from '../api/payroll'
import { getStaffCalendar, getStaffHours, getTimeOff, reviewTimeOff } from '../api/staff'
import { formatCurrency, formatLongDate, formatTime } from '../utils/format'
import { DAY_KINDS, COVERED, fixPayslip, payTypeLabel, payslipFix, planExtras, planTotal } from '../lib/pay'
import { TIME_OFF_TONE, parseDay } from '../lib/staffMk'
import { usePullRefresh } from '../lib/refresh'
import Header from '../components/Header'
import CrewSheet from '../components/CrewSheet'
import Icon from '../components/Icon'
import { PayslipSheet, PersonPaySheet, PlanStrip } from '../components/PaySheets'
import { partyBar } from '../components/BookingRow'
import { toast } from '../lib/toast'
import { useTierColors } from '../lib/tiers'
import {
  Avatar,
  Badge,
  Button,
  Callout,
  EmptyState,
  ErrorState,
  Field,
  Input,
  MonthBar,
  Segmented,
  Sheet,
  SkeletonList,
  Summary,
} from '../components/ui'
import { color, font, radius, size } from '../theme'

const VIEWS = [
  { key: 'crew', label: 'Crew' },
  { key: 'hours', label: 'Hours' },
  { key: 'pay', label: 'Pay' },
  { key: 'time-off', label: 'Days off' },
]

const KIND_LABEL = { vacation: 'Vacation', sick: 'Sick', unpaid: 'Unpaid', other: 'Other' }
const STATUS_LABEL = { pending: 'Pending', approved: 'Approved', rejected: 'Rejected' }

const thisMonth = () => {
  const d = new Date()
  return { year: d.getFullYear(), month: d.getMonth() + 1 }
}

/** "3 Oct – 7 Oct", or one day. Dates are calendar days, so no timezone shift. */
const range = (from, to) => {
  const fmt = (v) => parseDay(v).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
  return from.slice(0, 10) === to.slice(0, 10) ? fmt(from) : `${fmt(from)} to ${fmt(to)}`
}
const dayCount = (n) => `${n} ${n === 1 ? 'day' : 'days'}`

const hours = (n) => `${Math.round((n ?? 0) * 10) / 10} h`

/**
 * The owner's staff tools on the phone — the parts of the web's Staff section
 * worth having on the go: who works which party, everyone's hours and what they
 * come to, the month's payslips, and the days-off queue. Team management and the
 * pay rules stay on the web. In English, like the rest of the owner's screens.
 */
export default function StaffScreen() {
  const [view, setView] = useState('crew')
  const [{ year, month }, setMonth] = useState(thisMonth)
  const [pendingCount, setPendingCount] = useState(0)

  function step(delta) {
    const d = new Date(year, month - 1 + delta, 1)
    setMonth({ year: d.getFullYear(), month: d.getMonth() + 1 })
  }

  const label = new Date(year, month - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
  const views = VIEWS.map((v) =>
    v.key === 'time-off' && pendingCount > 0 ? { ...v, label: `${v.label} ${pendingCount}` } : v,
  )

  // The queue badge is wanted from the first screen, not only once the tab is opened.
  useEffect(() => {
    getTimeOff('pending')
      .then((list) => setPendingCount(list.length))
      .catch(() => {})
  }, [])

  return (
    <div>
      <Header title="Staff" />
      <div className="enter" style={styles.container}>
        <Segmented options={views} value={view} onChange={setView} />

        {view !== 'time-off' && (
          <MonthBar
            label={label}
            onPrev={() => step(-1)}
            onNext={() => step(1)}
            onLabel={() => setMonth(thisMonth())}
            prevLabel="Previous month"
            nextLabel="Next month"
          />
        )}

        {view === 'crew' && <CrewView year={year} month={month} />}
        {view === 'hours' && <HoursView year={year} month={month} />}
        {view === 'pay' && <PayView year={year} month={month} />}
        {view === 'time-off' && <TimeOffView onCountChange={setPendingCount} />}
      </div>
    </div>
  )
}

/* ── Crew: every party in the month, against the girls it needs ─────────────── */

function CrewView({ year, month }) {
  const tierColor = useTierColors()
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [onlyShort, setOnlyShort] = useState(false)
  const [showPast, setShowPast] = useState(false)
  const [editing, setEditing] = useState(null) // a calendar event while its crew sheet is open

  async function load() {
    setError(null)
    try {
      setData(await getStaffCalendar(year, month))
    } catch (err) {
      setError(err.message)
    }
  }

  usePullRefresh(load)

  useEffect(() => {
    setData(null)
    setShowPast(false)
    load()
  }, [year, month]) // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <ErrorState message={error} onRetry={load} />
  if (!data) return <SkeletonList count={5} />

  const now = Date.now()
  const events = [...data.events].sort((a, b) => a.eventDate.localeCompare(b.eventDate))
  const isShort = (e) => e.suggestedCrew > 0 && e.assignments.length < e.suggestedCrew
  const upcomingShort = events.filter((e) => isShort(e) && new Date(e.eventDate).getTime() >= now)
  const unstaffed = events.filter((e) => e.assignments.length === 0 && new Date(e.eventDate).getTime() >= now)
  const shown = onlyShort ? events.filter(isShort) : events
  // Today's party is what this screen is opened for, so what is over is folded away
  // unless the whole month is.
  const startOfToday = new Date().setHours(0, 0, 0, 0)
  const past = shown.filter((e) => new Date(e.eventDate).getTime() < startOfToday)
  const coming = shown.filter((e) => new Date(e.eventDate).getTime() >= startOfToday)
  const staff = data.staff.filter((s) => s.isActive !== false)

  return (
    <>
      <Summary
        items={[
          { value: events.length, label: 'parties' },
          { value: upcomingShort.length, label: 'short of girls', tone: upcomingShort.length ? 'warning' : null },
          { value: unstaffed.length, label: 'with nobody yet', tone: unstaffed.length ? 'danger' : null },
        ]}
      />

      {events.length > 0 && (
        <Segmented
          options={[
            { key: 'all', label: 'All parties' },
            { key: 'short', label: 'Short only' },
          ]}
          value={onlyShort ? 'short' : 'all'}
          onChange={(k) => setOnlyShort(k === 'short')}
        />
      )}

      {shown.length === 0 && (
        <EmptyState icon="balloon" title={onlyShort ? 'Every party has enough girls' : 'No parties this month'} />
      )}

      {coming.length > 0 && (
        <div className="cell-list bleed">
          {coming.map((e) => (
            <EventRow key={e.bookingId} e={e} short={isShort(e)} past={new Date(e.eventDate).getTime() < now} accent={tierColor(e.tierName ?? '')} onClick={() => setEditing(e)} />
          ))}
        </div>
      )}

      {past.length > 0 && coming.length > 0 && (
        <Button variant="neutral" full onClick={() => setShowPast((v) => !v)}>
          {showPast ? 'Hide earlier parties' : `Earlier this month (${past.length})`}
        </Button>
      )}
      {past.length > 0 && (showPast || coming.length === 0) && (
        <div className="cell-list bleed">
          {past.map((e) => (
            <EventRow key={e.bookingId} e={e} short={isShort(e)} past accent={tierColor(e.tierName ?? '')} onClick={() => setEditing(e)} />
          ))}
        </div>
      )}

      {editing && (
        <CrewSheet
          bookingId={editing.bookingId}
          title={`${editing.kidName || editing.customerName || 'Birthday'}, ${formatLongDate(editing.eventDate)}`}
          assignments={editing.assignments}
          staff={staff}
          needed={editing.suggestedCrew}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null)
            await load()
          }}
        />
      )}
    </>
  )
}

/** One party: when, whose, who is on it, and how many of the girls it needs. */
function EventRow({ e, short, past, accent, onClick }) {
  const date = new Date(e.eventDate)
  const dayOff = e.assignments.filter((a) => a.isOnTimeOff).map((a) => a.staffName.split(' ')[0])
  return (
    <button type="button" className="cell-button" style={styles.eventRow} onClick={onClick}>
      <span style={styles.when}>
        <span style={styles.day}>{date.getDate()}</span>
        <span style={font.footnote}>{date.toLocaleDateString(undefined, { weekday: 'short' })}</span>
      </span>
      <span style={{ ...styles.bar, background: partyBar(e.tierName ? accent : null, e.status === 'confirmed') }} aria-hidden="true" />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ ...font.headline, display: 'block' }}>
          {e.kidName || e.customerName || 'Birthday'}
          {e.kidAge ? `, ${e.kidAge}` : ''}
        </span>
        <span style={{ ...font.footnote, display: 'block' }}>
          {[formatTime(e.eventDate), e.tierName, `${e.kidsCount} kids`].filter(Boolean).join(' · ')}
          {e.status !== 'confirmed' && <b style={{ color: color.danger, display: 'block' }}>Not confirmed</b>}
        </span>
        <span style={{ ...styles.crew, ...(e.assignments.length === 0 && !past ? { color: color.danger } : {}) }}>
          {e.assignments.length ? e.assignments.map((a) => a.staffName.split(' ')[0]).join(', ') : 'Nobody on it'}
        </span>
        {dayOff.length > 0 && <span style={{ ...styles.crew, color: color.danger }}>Day off: {dayOff.join(', ')}</span>}
      </span>
      <Badge tone={short && !past ? 'warning' : 'slate'}>
        {e.suggestedCrew > 0 ? `${e.assignments.length} of ${e.suggestedCrew}` : `${e.assignments.length} on it`}
      </Badge>
    </button>
  )
}

/* ── Hours: each person's month, and what it pays ───────────────────────────── */

function HoursView({ year, month }) {
  const [data, setData] = useState(null)
  const [payroll, setPayroll] = useState(null) // null = not known, so nothing is said about payslips
  const [error, setError] = useState(null)
  const [person, setPerson] = useState(null)
  const [slip, setSlip] = useState(null)
  const [busy, setBusy] = useState(false)
  const shown = useRef('')
  shown.current = `${year}-${month}`

  async function load() {
    const asked = `${year}-${month}`
    setError(null)
    try {
      const [hoursData, pay] = await Promise.all([getStaffHours(year, month), getPayroll(year, month).catch(() => null)])
      if (shown.current !== asked) return // another month was opened meanwhile
      setData(hoursData)
      setPayroll(pay)
    } catch (err) {
      if (shown.current === asked) setError(err.message)
    }
  }

  usePullRefresh(load)

  useEffect(() => {
    setData(null)
    setPayroll(null)
    load()
  }, [year, month]) // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <ErrorState message={error} onRetry={load} />
  if (!data) return <SkeletonList count={4} />

  const slipOf = (p) => payroll?.paychecks.find((s) => s.userId === p.userId) ?? null
  const planned = data.people.filter((p) => p.plan)
  const teamNet = planned.reduce((n, p) => n + planTotal(p.plan), 0)
  const missing = payroll ? data.people.filter((p) => !slipOf(p)).length : 0
  // Unpaid ones that no longer agree with the calendar. One with bonuses is left
  // for its own sheet, because replacing it would drop them.
  const fixes = data.people
    .map((p) => ({ slip: slipOf(p), fix: payslipFix(slipOf(p), p.plan) }))
    .filter((f) => f.fix && !f.slip.isPaid && (f.fix === 'recount' || !f.slip.lines?.length))
  const toSave = missing + fixes.length

  async function saveAll() {
    const redo = fixes.filter((f) => f.fix === 'redo').length
    if (redo && !confirm(`${redo} ${redo === 1 ? 'payslip was' : 'payslips were'} made with other pay rules and will be replaced. Continue?`)) return
    setBusy(true)
    try {
      if (missing) await generatePayroll(year, month)
      for (const f of fixes) await fixPayslip(f.slip, f.fix)
      toast(`Payslips saved: ${missing} new, ${fixes.length} updated`, 'success')
    } catch (err) {
      toast(err.message)
    }
    await load()
    setBusy(false)
  }

  return (
    <>
      <Summary
        items={[
          ...(planned.length ? [{ value: formatCurrency(teamNet), label: 'team pay, neto' }] : []),
          { value: data.birthdayCount, label: `parties, ${hours(data.shiftHours)} each` },
          { value: hours(data.neededHours), label: 'needed' },
          ...(data.weekendBirthdayCount != null ? [{ value: data.weekendBirthdayCount, label: 'on weekends' }] : []),
          { value: data.shortCount, label: 'short of girls', tone: data.shortCount ? 'warning' : null },
        ]}
      />

      {toSave > 0 && (
        <Button full disabled={busy} onClick={saveAll}>
          {busy ? 'Saving…' : `Save ${toSave} ${toSave === 1 ? 'payslip' : 'payslips'}`}
        </Button>
      )}

      {planned.length > 0 && (
        <div style={styles.legend}>
          {[COVERED, ...DAY_KINDS].map((k) => (
            <span key={k.key} style={styles.legendItem}>
              <span style={{ ...styles.legendDot, background: k.hue }} /> {k.label}
            </span>
          ))}
        </div>
      )}

      {data.people.length === 0 ? (
        <EmptyState icon="people" title="Nobody on the team yet" />
      ) : (
        <div className="cell-list bleed">
          {data.people.map((p) => (
            <PersonRow key={p.userId} p={p} slip={slipOf(p)} hasPayroll={!!payroll} onClick={() => setPerson(p)} />
          ))}
        </div>
      )}

      {person && (
        <PersonPaySheet
          person={data.people.find((p) => p.userId === person.userId) ?? person}
          slip={slipOf(person)}
          year={year}
          month={month}
          onClose={() => setPerson(null)}
          onChanged={load}
          onOpenSlip={(s) => {
            setPerson(null)
            setSlip(s)
          }}
        />
      )}
      {slip && <PayslipSheet slip={slip} onClose={() => setSlip(null)} onChanged={load} />}
    </>
  )
}

function PersonRow({ p, slip, hasPayroll, onClick }) {
  const target = p.targetHours > 0 ? p.targetHours : null
  const pct = target ? Math.min(100, (p.assignedHours / target) * 100) : 0
  const over = p.freeHours != null && p.freeHours < 0
  const extras = p.plan ? planExtras(p.plan).filter((e) => e.count > 0) : []
  const state = !hasPayroll
    ? null
    : !slip
      ? { text: 'No payslip', tone: color.muted }
      : slip.isPaid
        ? { text: 'Paid', tone: color.success }
        : payslipFix(slip, p.plan)
          ? { text: 'Payslip out of date', tone: color.warning }
          : { text: 'Payslip ready', tone: color.text }
  return (
    <button type="button" className="cell-button" style={styles.personButton} onClick={onClick} disabled={!hasPayroll && !p.plan}>
      <span style={styles.personHead}>
        <Avatar name={p.fullName} hex={p.colorHex} />
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ ...font.headline, display: 'block' }}>{p.fullName}</span>
          <span style={{ ...font.footnote, display: 'block' }}>
            {p.weeklyHours > 0 ? `${hours(p.weeklyHours)} a week` : 'No set hours'}
            {p.timeOffDays > 0 ? `, ${dayCount(p.timeOffDays)} off` : ''}
          </span>
        </span>
        <span style={{ textAlign: 'right' }}>
          <span style={{ ...font.title3, display: 'block' }}>{p.plan ? formatCurrency(planTotal(p.plan)) : hours(p.assignedHours)}</span>
          {state && <span style={{ ...font.footnote, color: state.tone, fontWeight: 600 }}>{state.text}</span>}
        </span>
        <Icon name="chevronRight" size={16} strokeWidth={2.2} style={{ color: color.faint }} />
      </span>

      {p.plan && (
        <>
          <PlanStrip plan={p.plan} />
          <span style={styles.personStats}>
            <span>
              <b>{p.plan.covered}</b> of {p.plan.included} in basic
            </span>
            {extras.map((e) => (
              <span key={e.key}>
                <b style={{ color: e.hue }}>{e.count}</b> {e.key === 'regular' ? 'regular' : e.label} × {e.rate}
              </span>
            ))}
          </span>
        </>
      )}

      {target && (
        <span style={styles.track}>
          <span className="grow" style={{ ...styles.fill, display: 'block', width: `${pct}%`, background: over ? color.warning : color.primary }} />
        </span>
      )}
      <span style={styles.personStats}>
        <span>
          <b>{hours(p.assignedHours)}</b>{target ? ` of ${hours(target)}` : ''}
        </span>
        <span>
          <b>{p.assignedCount}</b> parties{p.selfAssignedCount ? ` (${p.selfAssignedCount} self)` : ''}
        </span>
        {p.sundayCount > 0 && <span><b>{p.sundayCount}</b> on Sunday</span>}
        {p.holidayCount > 0 && <span><b>{p.holidayCount}</b> on a holiday</span>}
        {p.freeHours != null && (
          <span style={{ color: over ? color.warning : color.muted }}>
            <b>{hours(Math.abs(p.freeHours))}</b> {over ? 'over' : 'free'}
          </span>
        )}
        <span>max {hours(p.maxHours)}</span>
      </span>
    </button>
  )
}

/* ── Pay: the month's payslips ──────────────────────────────────────────────── */

function PayView({ year, month }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [slip, setSlip] = useState(null)
  const [busy, setBusy] = useState(null)
  const shown = useRef('')
  shown.current = `${year}-${month}`

  async function load() {
    const asked = `${year}-${month}`
    setError(null)
    try {
      const next = await getPayroll(year, month)
      if (shown.current === asked) setData(next)
    } catch (err) {
      if (shown.current === asked) setError(err.message)
    }
  }

  usePullRefresh(load)

  useEffect(() => {
    setData(null)
    load()
  }, [year, month]) // eslint-disable-line react-hooks/exhaustive-deps

  async function run(name, work, done) {
    setBusy(name)
    try {
      toast(done(await work()), 'success')
    } catch (err) {
      toast(err.message)
    }
    await load()
    setBusy(null)
  }

  if (error) return <ErrorState message={error} onRetry={load} />
  if (!data) return <SkeletonList count={4} />

  const { paychecks, missing } = data
  const create = missing.length > 0 && (
    <Button
      full
      variant={paychecks.length ? 'neutral' : 'primary'}
      disabled={!!busy}
      onClick={() => run('create', () => generatePayroll(year, month), () => 'Payslips created')}
    >
      {busy === 'create' ? 'Creating…' : `Create ${missing.length} ${missing.length === 1 ? 'payslip' : 'payslips'}`}
    </Button>
  )

  return (
    <>
      {paychecks.length === 0 ? (
        <EmptyState
          icon="people"
          title="No payslips for this month"
          detail={missing.length ? `Create one for everybody: ${missing.map((m) => m.fullName).join(', ')}.` : 'Nobody on the team is paid through payroll.'}
        />
      ) : (
        <Summary
          items={[
            { value: formatCurrency(data.unpaidTotal), label: 'still to pay', tone: data.unpaidTotal > 0 ? 'warning' : 'success' },
            { value: formatCurrency(data.netTotal), label: 'neto' },
            { value: formatCurrency(data.grossTotal), label: 'bruto' },
          ]}
        />
      )}

      {paychecks.length > 0 && data.outOfSyncCount > 0 && (
        <Callout tone="warning">
          <p style={{ ...font.body, color: color.text }}>
            {data.outOfSyncCount} of {paychecks.length} {paychecks.length === 1 ? 'wage' : 'wages'} missing or old in this month’s bills.
          </p>
          <Button
            size="small"
            style={{ marginTop: 10 }}
            disabled={!!busy}
            onClick={() => run('post', () => postPayroll(year, month), (r) => `${formatCurrency(r.postedTotal)} of wages in bills`)}
          >
            {busy === 'post' ? 'Adding…' : 'Add wages to bills'}
          </Button>
        </Callout>
      )}

      {paychecks.length > 0 && (
        <div className="cell-list bleed">
          {paychecks.map((s) => (
            <button key={s.id} type="button" className="cell-button" style={styles.slipRow} onClick={() => setSlip(s)}>
              <Avatar name={s.staffName} hex={s.staffColorHex} />
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ ...font.headline, display: 'block' }}>{s.staffName}</span>
                <span style={{ ...font.footnote, display: 'block' }}>
                  {payTypeLabel(s.payType)}
                  {s.payType === 'hourly' ? `, ${hours(s.hours)}` : ''}
                  {s.payType === 'birthday_plan' || s.payType === 'per_event' ? `, ${s.eventsCount} ${s.eventsCount === 1 ? 'birthday' : 'birthdays'}` : ''}
                </span>
              </span>
              <span style={{ textAlign: 'right' }}>
                <span style={{ ...font.headline, display: 'block' }}>{formatCurrency(s.totalNet)}</span>
                <span style={{ ...font.footnote, fontWeight: 600, color: s.isPaid ? color.success : color.warning }}>{s.isPaid ? 'Paid' : 'Not paid'}</span>
              </span>
              <Icon name="chevronRight" size={16} strokeWidth={2.2} style={{ color: color.faint }} />
            </button>
          ))}
        </div>
      )}
      {paychecks.length > 0 && missing.length > 0 && <p style={font.subhead}>No payslip yet: {missing.map((m) => m.fullName).join(', ')}.</p>}
      {create}

      {slip && <PayslipSheet key={slip.id} slip={slip} onClose={() => setSlip(null)} onChanged={load} />}
    </>
  )
}

/* ── Days off: the queue ────────────────────────────────────────────────────── */

function TimeOffView({ onCountChange }) {
  const [filter, setFilter] = useState('pending')
  const [list, setList] = useState(null)
  const [error, setError] = useState(null)
  const [reviewing, setReviewing] = useState(null) // { request, status, note }
  const [busy, setBusy] = useState(false)

  async function load() {
    setError(null)
    try {
      const rows = await getTimeOff(filter === 'all' ? undefined : filter)
      setList(rows)
      if (filter === 'pending') onCountChange(rows.length)
    } catch (err) {
      setError(err.message)
    }
  }

  usePullRefresh(load)

  useEffect(() => {
    setList(null)
    load()
  }, [filter]) // eslint-disable-line react-hooks/exhaustive-deps

  async function submitReview() {
    setBusy(true)
    try {
      await reviewTimeOff(reviewing.request.id, reviewing.status, reviewing.note.trim() || null)
      setReviewing(null)
      await load()
      if (filter !== 'pending') getTimeOff('pending').then((r) => onCountChange(r.length)).catch(() => {})
    } catch (err) {
      toast(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Segmented
        options={[
          { key: 'pending', label: 'Waiting' },
          { key: 'approved', label: 'Approved' },
          { key: 'all', label: 'All' },
        ]}
        value={filter}
        onChange={setFilter}
      />

      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : !list ? (
        <SkeletonList count={3} />
      ) : list.length === 0 ? (
          <EmptyState
            icon="calendar"
            title={filter === 'pending' ? 'Nothing waiting' : 'No days off here'}
            detail={filter === 'pending' ? 'When somebody asks for days off, it shows up here.' : undefined}
          />
      ) : (
        <div className="cell-list">
          {list.map((r) => (
            <div key={r.id} style={styles.person}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Avatar name={r.staffName} hex={r.staffColorHex} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={font.headline}>{r.staffName}</p>
                  <p style={font.footnote}>
                    {range(r.startDate, r.endDate)}, {dayCount(r.dayCount)}
                  </p>
                </div>
                <Badge tone={TIME_OFF_TONE[r.status] ?? 'slate'}>
                  {STATUS_LABEL[r.status] ?? r.status}
                </Badge>
              </div>
              <p style={font.body}>
                {KIND_LABEL[r.kind] ?? r.kind}
                {r.reason ? `: “${r.reason}”` : ''}
                {!r.selfRequested && <span style={{ color: color.muted }}> (entered by you)</span>}
              </p>
              {r.reviewNote && <p style={font.footnote}>Your answer: {r.reviewNote}</p>}

              {/* Parties they are already on inside these days: has to be sorted
                  out before approving, and the calendar cannot show it. */}
              {r.clashes?.length > 0 && (
                <Callout tone="warning">
                  <p style={{ ...font.subhead, color: color.text }}>
                    On {r.clashes.length} {r.clashes.length === 1 ? 'party' : 'parties'} in these days:{' '}
                    {r.clashes
                      .map((c) => `${formatLongDate(c.eventDate)}${c.kidName ? ` (${c.kidName})` : ''}`)
                      .join(', ')}
                  </p>
                </Callout>
              )}

              {r.status === 'pending' && (
                <div style={{ display: 'flex', gap: 8 }}>
                  <Button
                    variant="success"
                    full
                    onClick={() => setReviewing({ request: r, status: 'approved', note: '' })}
                  >
                    Approve
                  </Button>
                  <Button
                    variant="danger"
                    full
                    onClick={() => setReviewing({ request: r, status: 'rejected', note: '' })}
                  >
                    Refuse
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {reviewing && (
        <Sheet
          title={reviewing.status === 'approved' ? 'Approve days off' : 'Refuse days off'}
          subtitle={`${reviewing.request.staffName}, ${range(reviewing.request.startDate, reviewing.request.endDate)}, ${dayCount(reviewing.request.dayCount)}`}
          onClose={() => setReviewing(null)}
          footer={
            <Button
              full
              variant={reviewing.status === 'approved' ? 'primary' : 'danger'}
              style={{ marginTop: 14 }}
              disabled={busy}
              onClick={submitReview}
            >
              {busy ? 'Saving…' : reviewing.status === 'approved' ? 'Approve' : 'Refuse'}
            </Button>
          }
        >
          <Field label="Note for them (optional)" hint="They see it on their screen.">
            <Input
              value={reviewing.note}
              placeholder={reviewing.status === 'approved' ? 'Enjoy!' : 'We are short that weekend'}
              onChange={(e) => setReviewing((r) => ({ ...r, note: e.target.value }))}
            />
          </Field>
        </Sheet>
      )}
    </>
  )
}

const styles = {
  container: { padding: '4px 16px 0', display: 'flex', flexDirection: 'column', gap: 16 },

  eventRow: {
    display: 'flex',
    alignItems: 'stretch',
    gap: 12,
    width: '100%',
    minHeight: 72,
    padding: '10px 16px',
    background: 'transparent',
    border: 'none',
    textAlign: 'left',
    color: color.text,
  },
  when: { width: 30, flexShrink: 0, display: 'flex', flexDirection: 'column' },
  day: { fontSize: size.title, lineHeight: '22px', fontWeight: 700 },
  bar: { width: 4, borderRadius: radius.pill, flexShrink: 0 },
  crew: { ...font.subhead, display: 'block', color: color.text, marginTop: 2 },

  person: { display: 'flex', flexDirection: 'column', gap: 10, padding: '14px 0' },
  personButton: { display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 10, width: '100%', padding: '14px 16px', textAlign: 'left', background: 'transparent', border: 'none', color: color.text },
  personHead: { display: 'flex', alignItems: 'center', gap: 10 },
  slipRow: { display: 'flex', alignItems: 'center', gap: 10, width: '100%', minHeight: 68, padding: '10px 16px', textAlign: 'left', background: 'transparent', border: 'none', color: color.text },
  legend: { display: 'flex', flexWrap: 'wrap', gap: '4px 16px', ...font.footnote },
  legendItem: { display: 'inline-flex', alignItems: 'center', gap: 6 },
  legendDot: { width: 10, height: 10, borderRadius: radius.pill },
  track: { display: 'block', height: 6, borderRadius: radius.pill, background: 'var(--track)', overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.pill },
  personStats: { display: 'flex', flexWrap: 'wrap', gap: '4px 16px', ...font.footnote },
}
