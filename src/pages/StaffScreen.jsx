import { useEffect, useState } from 'react'
import { getStaffCalendar, getStaffHours, getTimeOff, reviewTimeOff } from '../api/staff'
import { formatLongDate, formatTime } from '../utils/format'
import { TIME_OFF_TONE, parseDay } from '../lib/staffMk'
import Header from '../components/Header'
import CrewSheet from '../components/CrewSheet'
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
 * worth having on the go: who works which party, everyone's hours for the month,
 * and the days-off queue. Team management and payroll stay on the web, where
 * the forms have room. In English, like the rest of the owner's screens.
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

/* ── Hours: each person's month ─────────────────────────────────────────────── */

function HoursView({ year, month }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)

  async function load() {
    setError(null)
    try {
      setData(await getStaffHours(year, month))
    } catch (err) {
      setError(err.message)
    }
  }

  useEffect(() => {
    setData(null)
    load()
  }, [year, month]) // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <ErrorState message={error} onRetry={load} />
  if (!data) return <SkeletonList count={4} />

  return (
    <>
      <Summary
        items={[
          { value: data.birthdayCount, label: `parties, ${hours(data.shiftHours)} each` },
          { value: hours(data.neededHours), label: 'needed' },
          ...(data.weekendBirthdayCount != null ? [{ value: data.weekendBirthdayCount, label: 'on weekends' }] : []),
          { value: data.shortCount, label: 'short of girls', tone: data.shortCount ? 'warning' : null },
        ]}
      />

      {data.people.length === 0 ? (
          <EmptyState icon="people" title="Nobody on the team yet" />
      ) : (
        <div className="cell-list">
          {data.people.map((p) => {
            const target = p.targetHours > 0 ? p.targetHours : null
            const pct = target ? Math.min(100, (p.assignedHours / target) * 100) : 0
            const over = p.freeHours != null && p.freeHours < 0
            return (
              <div key={p.userId} style={styles.person}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Avatar name={p.fullName} hex={p.colorHex} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={font.headline}>{p.fullName}</p>
                    <p style={font.footnote}>
                      {p.weeklyHours > 0 ? `${hours(p.weeklyHours)} a week` : 'No set hours'}
                      {p.timeOffDays > 0 ? `, ${dayCount(p.timeOffDays)} off` : ''}
                    </p>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <p style={font.title3}>{hours(p.assignedHours)}</p>
                    <p style={font.footnote}>{target ? `of ${hours(target)}` : `${p.assignedCount} parties`}</p>
                  </div>
                </div>
                {target && (
                  <div style={styles.track}>
                    <div
                      className="grow"
                      style={{ ...styles.fill, width: `${pct}%`, background: over ? color.warning : color.primary }}
                    />
                  </div>
                )}
                <div style={styles.personStats}>
                  <span>
                    <b>{p.assignedCount}</b> parties{p.selfAssignedCount ? ` (${p.selfAssignedCount} self)` : ''}
                  </span>
                  {p.sundayCount > 0 && (
                    <span>
                      <b>{p.sundayCount}</b> on Sunday
                    </span>
                  )}
                  {p.holidayCount > 0 && (
                    <span>
                      <b>{p.holidayCount}</b> on a holiday
                    </span>
                  )}
                  {p.freeHours != null && (
                    <span style={{ color: over ? color.warning : color.muted }}>
                      <b>{hours(Math.abs(p.freeHours))}</b> {over ? 'over' : 'free'}
                    </span>
                  )}
                  <span>max {hours(p.maxHours)}</span>
                </div>
              </div>
            )
          })}
        </div>
      )}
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
  track: { height: 6, borderRadius: radius.pill, background: 'var(--track)', overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.pill },
  personStats: { display: 'flex', flexWrap: 'wrap', gap: '4px 16px', ...font.footnote },
}
