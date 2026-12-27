import { useEffect, useMemo, useRef, useState } from 'react'
import { getBookings } from '../api/bookings'
import { useAuth } from '../contexts/AuthContext'
import { formatCountdown, formatCurrency, formatRelativeDay, formatTime, needsCall, toDateKey } from '../utils/format'
import BookingDetailScreen from './BookingDetailScreen'
import CalendarView from '../components/CalendarView'
import BookingRow, { BookingState, bookingName, partyLight, partyLine, partyTitle } from '../components/BookingRow'
import Header, { BarButton } from '../components/Header'
import Icon from '../components/Icon'
import { Button, Callout, Chip, ChipScroller, EmptyState, ErrorState, SearchField, SkeletonList } from '../components/ui'
import { useTierColors } from '../lib/tiers'
import { isUnreachable, saveBookings, savedBookings, savedWhen } from '../lib/offline'
import { usePullRefresh } from '../lib/refresh'
import { toast } from '../lib/toast'
import { color, font, radius, size } from '../theme'

// Status tabs act on upcoming bookings; "Finished" is a separate tab for
// everything whose date has already passed.
const FILTERS = [
  { key: 'all', label: 'Upcoming' },
  // The to-do list: going ahead, order not taken yet.
  { key: 'needs_call', label: 'Needs call' },
  { key: 'pending', label: 'Pending' },
  { key: 'in_plan', label: 'In plan' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'finished', label: 'Finished' },
]

// A party stays in Upcoming while it is going on: it only counts as finished
// once this long has passed since it started.
const PARTY_HOURS = 3
const isFinished = (b) => b.eventDate && new Date(b.eventDate).getTime() + PARTY_HOURS * 3_600_000 < Date.now()
const isLive = (b) => b.eventDate && !isFinished(b) && new Date(b.eventDate).getTime() <= Date.now()

function sortByEventDate(bookings, direction = 'asc') {
  const dir = direction === 'desc' ? -1 : 1
  return [...bookings].sort((a, b) => {
    if (!a.eventDate && !b.eventDate) return 0
    if (!a.eventDate) return 1 // undated always sinks to the bottom
    if (!b.eventDate) return -1
    return dir * (new Date(a.eventDate) - new Date(b.eventDate))
  })
}

function matchesSearch(booking, query) {
  if (!query) return true
  const haystack = [
    booking.customerName,
    booking.customerLastName,
    booking.customerPhone,
    booking.customerEmail,
    booking.kidName,
    booking.tierName,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
  return haystack.includes(query.toLowerCase())
}

/** Consecutive bookings on the same day share one section, like Calendar's list. */
function groupByDay(bookings) {
  const groups = []
  for (const b of bookings) {
    const key = b.eventDate ? toDateKey(b.eventDate) : 'none'
    const last = groups[groups.length - 1]
    if (last && last.key === key) last.items.push(b)
    else groups.push({ key, iso: b.eventDate, items: [b] })
  }
  return groups
}

export default function BookingsScreen({ refreshKey, pendingBookingId, onConsumePendingBookingId, onCreate }) {
  const { isAdmin } = useAuth()
  const tierColor = useTierColors()
  const [bookings, setBookings] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [error, setError] = useState(null)
  const [filter, setFilter] = useState('all')
  const [view, setView] = useState('list')
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState(null)

  // When the list is the copy kept on the phone: when that copy was made.
  const [savedAt, setSavedAt] = useState(null)

  const hasLoaded = useRef(false)

  async function load() {
    setError(null)
    setIsRefreshing(true)
    try {
      const list = await getBookings()
      setBookings(list)
      setSavedAt(null)
      saveBookings(list)
    } catch (err) {
      const saved = !hasLoaded.current && isUnreachable(err) ? savedBookings() : null
      if (saved?.list) {
        setBookings(saved.list)
        setSavedAt(saved.at)
        hasLoaded.current = true
        return
      }
      // A list already on screen stays there; only an empty screen shows the error.
      if (hasLoaded.current) toast(err.message)
      else setError(err.message)
      return
    } finally {
      setIsLoading(false)
      setIsRefreshing(false)
    }
    hasLoaded.current = true
  }

  usePullRefresh(load)

  useEffect(() => {
    load()
  }, [refreshKey]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (pendingBookingId) {
      setSelectedId(pendingBookingId)
      onConsumePendingBookingId?.()
    }
  }, [pendingBookingId]) // eslint-disable-line react-hooks/exhaustive-deps

  const searched = useMemo(() => bookings.filter((b) => matchesSearch(b, query.trim())), [bookings, query])

  const upcoming = searched.filter((b) => !isFinished(b))
  const finished = searched.filter(isFinished)

  // Finished shows past bookings, most recent first; every other tab shows only
  // upcoming appointments, soonest first, optionally narrowed by status.
  let listBookings
  if (filter === 'finished') {
    listBookings = sortByEventDate(finished, 'desc')
  } else {
    const scoped =
      filter === 'all'
        ? upcoming
        : filter === 'needs_call'
          ? upcoming.filter(needsCall)
          : upcoming.filter((b) => b.status === filter)
    listBookings = sortByEventDate(scoped, 'asc')
  }

  // The calendar stays fully browsable across months; only the status filter
  // narrows it (Finished doesn't restrict the calendar to the past).
  const calendarBookings =
    filter === 'all' || filter === 'finished'
      ? searched
      : filter === 'needs_call'
        ? searched.filter((b) => !isFinished(b) && needsCall(b))
        : searched.filter((b) => b.status === filter)

  const counts = {
    all: upcoming.length,
    needs_call: upcoming.filter(needsCall).length,
    pending: upcoming.filter((b) => b.status === 'pending').length,
    in_plan: upcoming.filter((b) => b.status === 'in_plan').length,
    confirmed: upcoming.filter((b) => b.status === 'confirmed').length,
    finished: finished.length,
  }

  // The party on right now (or else the soonest) gets the spotlight; the rest follow grouped by day.
  const nextUp =
    filter !== 'finished' && filter !== 'needs_call' && !query && listBookings[0]?.eventDate ? listBookings[0] : null
  const rest = nextUp ? listBookings.slice(1) : listBookings
  const ready = !isLoading && !error

  return (
    <div>
      <Header
        title="Bookings"
        right={
          <>
            <BarButton
              label={view === 'list' ? 'Show calendar' : 'Show list'}
              onClick={() => setView(view === 'list' ? 'calendar' : 'list')}
            >
              <Icon name={view === 'list' ? 'calendar' : 'list'} size={23} strokeWidth={2.1} />
            </BarButton>
            <BarButton label="Refresh" onClick={load} disabled={isRefreshing}>
              <Icon
                name="refresh"
                size={22}
                strokeWidth={2.1}
                className={isRefreshing ? 'spin' : undefined}
              />
            </BarButton>
            {onCreate && (
              <BarButton label="New booking" onClick={() => onCreate()}>
                <Icon name="plus" size={26} strokeWidth={2.2} />
              </BarButton>
            )}
          </>
        }
      />

      <div className="enter" style={styles.container}>
        <SearchField value={query} onChange={setQuery} placeholder="Name, phone or package" />

        <ChipScroller label="Filter bookings" value={filter}>
          {FILTERS.map((f) => (
            <Chip
              key={f.key}
              role="radio"
              active={filter === f.key}
              count={isLoading ? undefined : counts[f.key]}
              alert={f.key === 'needs_call' && counts.needs_call > 0}
              onClick={() => setFilter(f.key)}
            >
              {f.label}
            </Chip>
          ))}
        </ChipScroller>

        {savedAt && (
          <Callout tone="slate" icon="clock" style={styles.saved} role="status">
            Saved copy from {savedWhen(savedAt)}. Newer changes are not in it.
          </Callout>
        )}
        {isLoading && <SkeletonList count={6} />}
        {error && !isLoading && <ErrorState message={error} onRetry={load} />}

        {ready && view === 'calendar' && (
          <CalendarView
            tierColor={tierColor}
            bookings={calendarBookings}
            onSelectBooking={setSelectedId}
            onCreateForDate={isAdmin && onCreate ? onCreate : undefined}
          />
        )}

        {ready && view === 'list' && listBookings.length === 0 && (
          <EmptyState
            icon={query ? 'search' : filter === 'finished' ? 'box' : filter === 'needs_call' ? 'check' : 'calendar'}
            title={
              query
                ? 'No match'
                : filter === 'finished'
                  ? 'No finished bookings yet'
                  : filter === 'needs_call'
                    ? 'Nobody left to call'
                    : 'No upcoming bookings'
            }
            detail={
              query
                ? `Nothing matches “${query.trim()}”. Try a name, phone number or package.`
                : filter === 'needs_call'
                  ? 'Every confirmed and planned party has its order taken.'
                  : filter === 'finished'
                  ? 'Parties move here automatically once their date has passed.'
                  : isAdmin
                    ? 'Add a booking taken over the phone and it will show up here.'
                    : 'New bookings will appear here as they come in.'
            }
            action={
              !query && filter !== 'finished' && filter !== 'needs_call' && onCreate ? (
                <Button size="small" onClick={() => onCreate()}>
                  <Icon name="plus" size={18} strokeWidth={2.4} /> New booking
                </Button>
              ) : null
            }
          />
        )}

        {ready && view === 'list' && nextUp && (
          <NextUpCard booking={nextUp} accent={tierColor(nextUp.tierId)} onClick={() => setSelectedId(nextUp.id)} />
        )}

        {ready &&
          view === 'list' &&
          groupByDay(rest).map((group) => (
            <section key={`${group.key}-${group.items[0].id}`} className="lazy" style={styles.day}>
              <h2 style={styles.dayHeader}>
                <span style={styles.dayName}>{group.iso ? formatRelativeDay(group.iso) : 'No date set'}</span>
                {group.iso && !/\d/.test(formatRelativeDay(group.iso)) && (
                  <span style={styles.dayDate}>
                    {new Date(group.iso).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}
                  </span>
                )}
              </h2>
              <div className="cell-list bleed">
                {group.items.map((booking) =>
                  // In the call list each row gets a one-tap Call beside it.
                  filter === 'needs_call' && booking.customerPhone ? (
                    <div key={booking.id} style={styles.callRow}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <BookingRow
                          booking={booking}
                          accent={tierColor(booking.tierId)}
                          showPrice={false}
                          showCall={false}
                          onClick={() => setSelectedId(booking.id)}
                        />
                      </div>
                      <a
                        href={`tel:${booking.customerPhone}`}
                        className="pressable"
                        style={styles.callButton}
                        aria-label={`Call ${bookingName(booking)}`}
                      >
                        <Icon name="phone" size={18} strokeWidth={2.2} />
                      </a>
                    </div>
                  ) : (
                    <BookingRow key={booking.id} booking={booking} accent={tierColor(booking.tierId)} onClick={() => setSelectedId(booking.id)} />
                  ),
                )}
              </div>
            </section>
          ))}
      </div>

      {selectedId && (
        <BookingDetailScreen
          key={selectedId}
          bookingId={selectedId}
          onBack={() => setSelectedId(null)}
          onChanged={load}
        />
      )}
    </div>
  )
}

function timeLeft(ms) {
  const mins = Math.max(0, Math.round(ms / 60_000))
  if (mins < 60) return `${mins} min left`
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return m ? `${h} h ${m} min left` : `${h} h left`
}

/**
 * The party on right now, or the next one: the one thing staff open the app to
 * see. It is named after the child, because it is their day, and it is the only
 * panel on the screen, in its package colour. While a party is on, a bar shows
 * how far through it the room is.
 */
function NextUpCard({ booking, accent, onClick }) {
  // Keeps "45 min left" and the bar honest while the screen stays open.
  const [, setTick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setTick((n) => n + 1), 60_000)
    return () => clearInterval(id)
  }, [])

  const live = isLive(booking)
  const start = new Date(booking.eventDate).getTime()
  const length = PARTY_HOURS * 3_600_000
  const done = live ? Math.min(1, (Date.now() - start) / length) : 0
  const time = formatTime(booking.eventDate)

  return (
    <button type="button" className="pressable party-light" style={{ ...styles.next, ...partyLight(accent) }} onClick={onClick}>
      <span style={styles.nextTop}>
        <span style={styles.eyebrow}>
          {live && <span className="live-dot" style={styles.liveDot} aria-hidden="true" />}
          {live ? 'On now' : 'Next party'}
        </span>
        <span>{live ? timeLeft(start + length - Date.now()) : formatCountdown(booking.eventDate)}</span>
      </span>

      <span style={styles.nextTitle}>{partyTitle(booking)}</span>
      <span style={styles.nextSub}>
        {formatRelativeDay(booking.eventDate)}
        {time ? ` at ${time}` : ''}
        {booking.kidName ? ` · ${bookingName(booking)}` : ''}
      </span>

      {live && (
        <span
          style={styles.track}
          role="progressbar"
          aria-label="Party progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(done * 100)}
        >
          <span className="grow" style={{ ...styles.trackFill, width: `${done * 100}%` }} />
        </span>
      )}

      <span style={styles.nextFoot}>
        <span style={{ flex: 1, minWidth: 0 }}>{partyLine(booking)}</span>
        <span style={styles.nextEnd}>
          <span style={styles.nextPrice}>{formatCurrency(booking.totalPrice)}</span>
          <BookingState booking={booking} />
        </span>
      </span>
    </button>
  )
}

const styles = {
  container: { padding: '4px 16px 0', display: 'flex', flexDirection: 'column', gap: 12 },

  saved: { ...font.subhead, padding: '12px 14px', borderRadius: radius.md },
  day: { containIntrinsicSize: 'auto 170px' },
  dayHeader: { display: 'flex', alignItems: 'baseline', gap: 8, padding: '12px 4px 8px' },
  dayName: { ...font.title3 },
  dayDate: { ...font.subhead },

  callRow: { display: 'flex', alignItems: 'center', paddingRight: 12 },
  callButton: {
    width: 48,
    height: 48,
    borderRadius: radius.pill,
    background: color.primarySoft,
    color: color.primaryDark,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },

  next: {
    display: 'flex',
    flexDirection: 'column',
    gap: 2,
    width: '100%',
    textAlign: 'left',
    padding: 20,
    border: 'none',
    borderRadius: radius.lg,
    color: color.text,
    marginTop: 4,
  },
  nextTop: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 6, fontSize: size.callout, fontWeight: 600 },
  eyebrow: { display: 'inline-flex', alignItems: 'center', gap: 7 },
  liveDot: { width: 9, height: 9, borderRadius: radius.pill, background: color.success, flexShrink: 0 },
  nextTitle: { ...font.title1, overflowWrap: 'anywhere' },
  nextSub: { ...font.subhead, color: color.text },
  track: {
    display: 'block',
    height: 6,
    borderRadius: radius.pill,
    background: 'color-mix(in srgb, var(--label) 14%, transparent)',
    overflow: 'hidden',
    margin: '12px 0 0',
  },
  trackFill: { display: 'block', height: '100%', borderRadius: radius.pill, background: color.text },
  nextFoot: { display: 'flex', alignItems: 'flex-end', gap: 12, marginTop: 14, fontSize: size.callout, lineHeight: '19px' },
  nextEnd: { display: 'flex', flexDirection: 'column', alignItems: 'flex-end', flexShrink: 0 },
  nextPrice: { fontSize: size.title, lineHeight: '23px', fontWeight: 700, whiteSpace: 'nowrap' },
}
