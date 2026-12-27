import { useMemo, useState } from 'react'
import { useTiers } from '../lib/tiers'
import { color, font, radius, size } from '../theme'
import BookingRow from './BookingRow'
import Icon from './Icon'
import { Chip, ChipScroller } from './ui'

// Week starts Monday (local convention). getDay(): 0 = Sun … 6 = Sat.
const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']

function dateKey(d) {
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function bookingTimeValue(b) {
  if (!b.eventDate) return Infinity
  const d = new Date(b.eventDate)
  const mins = d.getHours() * 60 + d.getMinutes()
  return mins === 0 ? Infinity : mins // untimed sinks to the bottom
}

export default function CalendarView({ bookings, onSelectBooking, onCreateForDate, tierColor = () => undefined }) {
  const today = new Date()
  const [viewDate, setViewDate] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1))
  const [selectedKey, setSelectedKey] = useState(() => dateKey(today))
  // null = every package; otherwise a tier id, or 'none' for bookings without one.
  const [tierFilter, setTierFilter] = useState(null)
  const tiers = useTiers()

  const tierKey = (b) => (b.tierId == null ? 'none' : b.tierId)
  const visible = useMemo(
    () => (tierFilter == null ? bookings : bookings.filter((b) => tierKey(b) === tierFilter)),
    [bookings, tierFilter],
  )

  // Counts are for the month on screen, across every package, so the chips read
  // as a tally: "Basic 6 · Pro 4 · Expert 2" for October.
  const monthChips = useMemo(() => {
    const y = viewDate.getFullYear()
    const m = viewDate.getMonth()
    const inMonth = bookings.filter((b) => {
      if (!b.eventDate) return false
      const d = new Date(b.eventDate)
      return d.getFullYear() === y && d.getMonth() === m
    })
    const count = (key) => inMonth.filter((b) => tierKey(b) === key).length
    // The server's tier order first (Basic, Pro, Expert…), then any retired tier
    // still on an old booking, then bookings with no package.
    const list = tiers.map((t) => ({ key: t.id, name: t.name, color: t.color, count: count(t.id) }))
    for (const b of inMonth) {
      if (b.tierId != null && !list.some((c) => c.key === b.tierId)) {
        list.push({ key: b.tierId, name: b.tierName ?? 'Package', color: tierColor(b.tierId) ?? 'var(--label-3)', count: count(b.tierId) })
      }
    }
    const none = count('none')
    if (none > 0) list.push({ key: 'none', name: 'No package', color: 'var(--label-3)', count: none })
    return { total: inMonth.length, list }
  }, [bookings, tiers, viewDate]) // eslint-disable-line react-hooks/exhaustive-deps

  const dotColor = (b) =>
    b.tierId == null ? 'var(--label-3)' : (tiers.find((t) => t.id === b.tierId)?.color ?? tierColor(b.tierId) ?? 'var(--label-3)')

  const byDate = useMemo(() => {
    const map = {}
    for (const b of visible) {
      if (!b.eventDate) continue
      const key = b.eventDate.slice(0, 10)
      ;(map[key] ??= []).push(b)
    }
    for (const key of Object.keys(map)) {
      map[key].sort((a, b) => bookingTimeValue(a) - bookingTimeValue(b))
    }
    return map
  }, [visible])

  const undated = visible.filter((b) => !b.eventDate)

  const cells = useMemo(() => {
    const year = viewDate.getFullYear()
    const month = viewDate.getMonth()
    const startOffset = (new Date(year, month, 1).getDay() + 6) % 7 // Monday-based
    const daysInMonth = new Date(year, month + 1, 0).getDate()

    const result = []
    for (let i = 0; i < startOffset; i++) result.push(null)
    for (let day = 1; day <= daysInMonth; day++) result.push(new Date(year, month, day))
    while (result.length % 7 !== 0) result.push(null)
    return result
  }, [viewDate])

  const todayKey = dateKey(today)
  const selectedBookings = selectedKey ? (byDate[selectedKey] ?? []) : []
  const selectedDate = selectedKey ? new Date(`${selectedKey}T00:00`) : null

  function changeMonth(delta) {
    setViewDate((d) => new Date(d.getFullYear(), d.getMonth() + delta, 1))
    setSelectedKey(null)
  }

  function goToday() {
    setViewDate(new Date(today.getFullYear(), today.getMonth(), 1))
    setSelectedKey(todayKey)
  }

  return (
    <div>
      {/* Month navigation: title leads, Today and the arrows trail. */}
      <div style={styles.nav}>
        <span style={styles.navTitle}>
          {viewDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
        </span>
        <div style={styles.navActions}>
          <button type="button" style={styles.todayButton} onClick={goToday}>
            Today
          </button>
          <button type="button" style={styles.navButton} onClick={() => changeMonth(-1)} aria-label="Previous month">
            <Icon name="chevronLeft" size={20} strokeWidth={2.4} />
          </button>
          <button type="button" style={styles.navButton} onClick={() => changeMonth(1)} aria-label="Next month">
            <Icon name="chevronRight" size={20} strokeWidth={2.4} />
          </button>
        </div>
      </div>

      {/* Package filter + tally for the month on screen. Dots on the grid take
          the same package colours, so the chips double as the legend. */}
      <ChipScroller label="Filter by package" value={tierFilter}>
        <Chip role="radio" active={tierFilter == null} count={monthChips.total} onClick={() => setTierFilter(null)}>
          All
        </Chip>
        {monthChips.list.map((c) => (
          <Chip
            key={c.key}
            role="radio"
            hex={c.key === 'none' ? undefined : c.color}
            count={c.count}
            active={tierFilter === c.key}
            onClick={() => setTierFilter(tierFilter === c.key ? null : c.key)}
          >
            {c.name}
          </Chip>
        ))}
      </ChipScroller>

      {/* Month grid */}
      <div className="card" style={styles.month}>
        <div style={styles.weekRow}>
          {WEEKDAYS.map((w) => (
            <span key={w} style={styles.weekday}>{w}</span>
          ))}
        </div>

        <div key={`${viewDate.getFullYear()}-${viewDate.getMonth()}`} className="anim-scrim" style={styles.grid}>
          {cells.map((date, idx) => {
            if (!date) return <div key={idx} style={styles.cell} />
            const key = dateKey(date)
            const dayBookings = byDate[key] ?? []
            const isToday = key === todayKey
            const isSelected = key === selectedKey
            const isWeekend = date.getDay() === 0 || date.getDay() === 6
            const label =
              date.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }) +
              (dayBookings.length
                ? `, ${dayBookings.length} ${dayBookings.length === 1 ? 'booking' : 'bookings'}`
                : '')
            return (
              <button
                key={idx}
                type="button"
                onClick={() => setSelectedKey(key)}
                aria-pressed={isSelected}
                aria-label={label}
                style={{ ...styles.cell, ...styles.dayCell }}
              >
                <span
                  style={{
                    ...styles.dayNumber,
                    ...(isWeekend ? { color: color.muted } : {}),
                    ...(isToday ? styles.todayNumber : {}),
                    ...(isSelected ? (isToday ? styles.selectedToday : styles.selectedNumber) : {}),
                  }}
                >
                  {date.getDate()}
                </span>
                <span style={styles.dotRow}>
                  {dayBookings.slice(0, 3).map((b, i) => (
                    // A party not yet confirmed is a hollow red ring, as on the web
                    // calendar, so a month of still-to-phone parties shows at a glance.
                    <span
                      key={i}
                      style={
                        b.status !== 'confirmed'
                          ? { ...styles.dot, ...styles.dotUnconfirmed }
                          : { ...styles.dot, background: dotColor(b) }
                      }
                    />
                  ))}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Selected-day agenda */}
      {selectedDate && (
        <section style={styles.agenda}>
          <div style={styles.agendaHeader}>
            <p style={styles.agendaDate}>
              {selectedDate.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
            </p>
            {selectedBookings.length > 0 && (
              <span style={styles.countText}>
                {selectedBookings.length} {selectedBookings.length === 1 ? 'booking' : 'bookings'}
              </span>
            )}
          </div>

          <div className="cell-list bleed">
            {selectedBookings.length === 0 ? (
              <div style={styles.emptyDay}>
                <p style={styles.emptyText}>No bookings on this day</p>
              </div>
            ) : (
              selectedBookings.map((b) => (
                <BookingRow key={b.id} booking={b} accent={tierColor(b.tierId)} onClick={() => onSelectBooking(b.id)} />
              ))
            )}

            {/* Absent for operators, who cannot create bookings — offering a button
                the server would refuse is worse than not offering one. */}
            {onCreateForDate && (
              <button
                type="button"
                className="cell-button"
                style={styles.newRow}
                onClick={() => onCreateForDate(selectedKey)}
              >
                <Icon name="plus" size={20} strokeWidth={2.3} />
                New booking on this day
              </button>
            )}
          </div>
        </section>
      )}

      {undated.length > 0 && (
        <p style={styles.undatedNote}>
          {undated.length} {undated.length === 1 ? 'booking has' : 'bookings have'} no date yet. Find them in the
          list view.
        </p>
      )}
    </div>
  )
}

const styles = {
  nav: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', margin: '0 -12px 4px 0' },
  navTitle: { ...font.title3 },
  navActions: { display: 'flex', alignItems: 'center' },
  navButton: {
    width: 48,
    height: 48,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'none',
    border: 'none',
    color: color.primary,
  },
  todayButton: { minHeight: 48, padding: '0 12px', background: 'none', border: 'none', color: color.primary, fontSize: size.body, fontWeight: 600 },
  month: { marginTop: 12, padding: '14px 8px 8px' },
  weekRow: { display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', marginBottom: 4 },
  weekday: { ...font.caption, textAlign: 'center', fontWeight: 600 },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', rowGap: 2 },
  cell: { minHeight: 48, display: 'flex', alignItems: 'center', justifyContent: 'center' },
  dayCell: { flexDirection: 'column', background: 'transparent', border: 'none', gap: 3, padding: 0 },
  dayNumber: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: size.body,
    color: color.text,
  },
  // Today is the accent; red is kept for "not confirmed".
  todayNumber: { color: color.primary, fontWeight: 700 },
  selectedNumber: { background: color.text, color: color.bg, fontWeight: 600 },
  selectedToday: { background: color.cta, color: color.onPrimary, fontWeight: 700 },
  dotRow: { display: 'flex', alignItems: 'center', gap: 3, height: 6 },
  dot: { width: 6, height: 6, borderRadius: radius.pill },
  dotUnconfirmed: { background: 'transparent', boxShadow: `inset 0 0 0 1.5px ${color.danger}` },

  agenda: { marginTop: 20 },
  agendaHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '0 4px 8px' },
  agendaDate: { ...font.title3 },
  countText: { ...font.subhead },
  emptyDay: { padding: 16 },
  emptyText: { ...font.subhead },
  newRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    width: '100%',
    minHeight: 56,
    padding: '0 16px',
    background: 'transparent',
    border: 'none',
    color: color.primary,
    fontSize: size.body,
    fontWeight: 600,
    textAlign: 'left',
  },
  undatedNote: { ...font.footnote, marginTop: 16 },
}
