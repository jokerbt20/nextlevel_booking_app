import { useEffect, useState } from 'react'
import {
  cancelBooking,
  confirmBooking,
  getBooking,
  rescheduleBooking,
  setInvitationSent,
  setOrderComplete,
  updateBookingStatus,
} from '../api/bookings'
import { getAssignments } from '../api/staff'
import { useAuth } from '../contexts/AuthContext'
import { useBackHandler } from '../lib/backStack'
import { FOOD_GROUPS, foodGroupOf, splitNotes } from '../lib/catalogue'
import { includesInvitation } from '../lib/clientSummary'
import { useTierColors } from '../lib/tiers'
import {
  formatCurrency,
  formatLongDate,
  formatTime,
  toDateKey,
  toTimeKey,
} from '../utils/format'
import Header, { BarButton } from '../components/Header'
import Icon from '../components/Icon'
import Screen from '../components/Screen'
import { BookingState, partyLight, partyTitle } from '../components/BookingRow'
import { isUnreachable, saveBooking, savedBooking, savedWhen } from '../lib/offline'
import { toast } from '../lib/toast'
import EditBookingScreen from './EditBookingScreen'
import ConsumptionScreen from './ConsumptionScreen'
import InvitationScreen from './InvitationScreen'
import ClientSummarySheet from '../components/ClientSummarySheet'
import { PartyProfitSheet } from '../components/PartyProfit'
import SupplierOrderSheet from '../components/SupplierOrderSheet'
import CrewSheet from '../components/CrewSheet'
import {
  Badge,
  Button,
  Callout,
  ErrorState,
  Field,
  Input,
  ListRow,
  PackageName,
  Row,
  Section,
  Segmented,
  Sheet,
  SkeletonList,
} from '../components/ui'
import { color, font, radius, size } from '../theme'

export default function BookingDetailScreen({ bookingId, onBack, onChanged }) {
  const { isAdmin } = useAuth()
  // { at, isPartial } while this is the copy kept on the phone. It can be read
  // but not changed: saving over it could undo something newer on the server.
  const [saved, setSaved] = useState(null)
  const canEdit = isAdmin && !saved
  const tierColor = useTierColors()
  const [booking, setBooking] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isBusy, setIsBusy] = useState(false)
  const [error, setError] = useState(null)
  const [isEditing, setIsEditing] = useState(false)
  const [isEditingConsumption, setIsEditingConsumption] = useState(false)
  const [isOrderingFood, setIsOrderingFood] = useState(false)
  const [open, setOpen] = useState(null) // 'summary' | 'invitation' | 'profit'
  const [reschedule, setReschedule] = useState(null) // { date, slot } while the sheet is open
  // The crew comes from its own endpoint. null = not loaded (or unavailable on
  // this server), which simply leaves the section out.
  const [crew, setCrew] = useState(null)
  const [isPickingCrew, setIsPickingCrew] = useState(false)

  async function loadCrew() {
    try {
      setCrew(await getAssignments(bookingId))
    } catch {
      setCrew(null)
    }
  }

  async function load() {
    setError(null)
    try {
      const fresh = await getBooking(bookingId)
      setBooking(fresh)
      setSaved(null)
      saveBooking(fresh)
    } catch (err) {
      const copy = !booking && isUnreachable(err) ? savedBooking(bookingId) : null
      // A booking already on screen stays readable when a refresh fails.
      if (booking) toast(err.message)
      else if (copy) {
        setBooking(copy.booking)
        setSaved(copy)
      }
      else setError(err.message)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    load()
    loadCrew()
  }, [bookingId]) // eslint-disable-line react-hooks/exhaustive-deps

  // Signal is back: swap the copy for the real thing.
  useEffect(() => {
    if (!saved) return
    const again = () => {
      load()
      loadCrew()
    }
    window.addEventListener('online', again)
    return () => window.removeEventListener('online', again)
  }, [saved]) // eslint-disable-line react-hooks/exhaustive-deps

  // Back returns to the list. A child screen opened from here registers after
  // this one and so takes precedence until it closes.
  useBackHandler(onBack)

  async function run(action) {
    setIsBusy(true)
    try {
      await action()
      await load()
      onChanged?.()
    } catch (err) {
      toast(err.message)
    } finally {
      setIsBusy(false)
    }
  }

  function handleCancel() {
    if (!confirm('Cancel this booking? This permanently deletes it and cannot be undone.')) return
    run(async () => {
      await cancelBooking(bookingId)
      onChanged?.()
      onBack()
    })
  }

  function submitReschedule() {
    if (!reschedule?.date || !reschedule?.slot) return
    // Wall-clock as picked — toISOString() would shift it by the timezone offset.
    run(() => rescheduleBooking(bookingId, `${reschedule.date}T${reschedule.slot}:00`))
    setReschedule(null)
  }

  if (isLoading || error || !booking) {
    return (
      <Screen label="Booking">
        <Header title="Booking" onBack={onBack} backLabel="Bookings" />
        <div style={styles.container}>
          {isLoading ? <SkeletonList count={5} /> : <ErrorState message={error} onRetry={load} />}
        </div>
      </Screen>
    )
  }

  const customerName = [booking.customerName, booking.customerLastName].filter(Boolean).join(' ')
  const { pizzaLine, freeText } = splitNotes(booking.notes)
  const time = formatTime(booking.eventDate)
  const phone = booking.customerPhone
  const email = booking.customerEmail

  const billed = (booking.items ?? []).filter((i) => i.billingMode !== 'included')
  const included = (booking.items ?? []).filter((i) => i.billingMode === 'included')
  // Older bookings predate the item split and only carry `lineItems`.
  const legacyLines = billed.length === 0 && included.length === 0 ? (booking.lineItems ?? []) : []
  const foodLines = [
    ...included.map((l) => ({ ...l, included: true })),
    ...billed,
    ...legacyLines.map((l, i) => ({ ...l, id: `legacy-${i}` })),
  ]
  const hasPizzaItems = foodLines.some((l) => foodGroupOf(l) === 'pizza')

  function changeStatus(next) {
    if (next === booking.status) return
    run(() => (next === 'confirmed' ? confirmBooking(bookingId) : updateBookingStatus(bookingId, next)))
  }

  const facts = [
    booking.kidsCount != null && `${booking.kidsCount} kids`,
    booking.adultsCount > 0 && `${booking.adultsCount} adults`,
    booking.girlsNeeded > 0 && `${booking.girlsNeeded} ${booking.girlsNeeded === 1 ? 'girl' : 'girls'} needed`,
  ].filter(Boolean)

  return (
    <Screen label="Booking">
      <Header
        title={customerName || 'Unknown customer'}
        onBack={onBack}
        backLabel="Bookings"
        right={
          canEdit && (
            <BarButton onClick={() => setIsEditing(true)} disabled={isBusy}>
              Edit
            </BarButton>
          )
        }
      />

      <div style={styles.container}>
        {saved && (
          <Callout tone="slate" icon="clock" role="status">
            <p style={font.subhead}>
              Saved copy from {savedWhen(saved.at)}. You can change it when the connection is back.
              {saved.isPartial ? ' Food and extras are not in it.' : ''}
            </p>
          </Callout>
        )}
        {/* Whose party, when, and how big: what the screen is opened to find out. */}
        <div className="party-light" style={{ ...styles.hero, ...partyLight(tierColor(booking.tierId)) }}>
          <h2 style={styles.heroTitle}>{booking.kidName ? partyTitle(booking) : 'Birthday party'}</h2>
          <p style={styles.heroWhen}>
            {formatLongDate(booking.eventDate)}
            {time ? ` at ${time}` : ''}
          </p>
          <p style={styles.heroFacts}>
            <PackageName name={booking.tierName} accent={tierColor(booking.tierId)} />
            {facts.map((f) => (
              <span key={f}>{f}</span>
            ))}
            {booking.status !== 'confirmed' && (
              <BookingState booking={booking} showCall={false} style={{ fontSize: size.body, lineHeight: '21px' }} />
            )}
          </p>
        </div>

        {(phone || email) && (
          <div style={styles.quick}>
            {phone && <QuickAction icon="phone" label="Call" href={`tel:${phone}`} />}
            {phone && <QuickAction icon="message" label="Message" href={`sms:${phone}`} />}
            {email && <QuickAction icon="mail" label="Email" href={`mailto:${email}`} />}
          </div>
        )}

        {/* Whether the order is taken is its own question, separate from status:
            a confirmed party can still need a call. Reopening undoes it, so no
            confirmation is asked either way. */}
        <OrderCard
          booking={booking}
          canEdit={canEdit}
          busy={isBusy}
          onToggle={() => run(() => setOrderComplete(bookingId, !booking.isOrderComplete))}
        />

        {/* Notes carry allergies and special requests, so they come before the rest. */}
        {freeText && (
          <Section title="Notes">
            <p style={styles.notesText}>{freeText}</p>
          </Section>
        )}

        {canEdit && (
          <Section title="Status" footer={STATUS_HINT[booking.status]}>
            <Segmented
              options={STATUS_OPTIONS}
              value={booking.status}
              onChange={isBusy ? () => {} : changeStatus}
            />
          </Section>
        )}

        {/* What is done to a party on the day. Ordering the food is for everyone:
            it is not an edit and carries no prices, as on the web. */}
        {!saved && (
        <Section>
          <ListRow icon="truck" title="Order food" detail="Viber" onClick={() => setIsOrderingFood(true)} />
          {isAdmin && (
            <>
              <ListRow
                icon="cup"
                title="Drinks & snacks"
                detail="Record"
                disabled={isBusy}
                onClick={() => setIsEditingConsumption(true)}
              />
              <ListRow
                icon="clock"
                title="Reschedule"
                disabled={isBusy}
                onClick={() =>
                  setReschedule({
                    date: toDateKey(booking.eventDate) || toDateKey(new Date().toISOString()),
                    slot: toTimeKey(booking.eventDate) || '17:00',
                  })
                }
              />
            </>
          )}
        </Section>
        )}

        {canEdit && (
          <Section title="For the customer">
            <ListRow icon="send" title="Send summary" detail="Viber" onClick={() => setOpen('summary')} />
            <ListRow
              icon="sparkles"
              title="Invitation"
              detail={
                booking.invitationSent ? (
                  <span style={{ color: color.success, fontWeight: 600 }}>Sent</span>
                ) : includesInvitation(booking.tierName) ? (
                  <span style={{ color: color.warning, fontWeight: 600 }}>Not sent</span>
                ) : null
              }
              onClick={() => setOpen('invitation')}
            />
          </Section>
        )}

        {crew && (
          <CrewSection
            crew={crew}
            needed={booking.girlsNeeded ?? 0}
            canEdit={canEdit}
            onEdit={() => setIsPickingCrew(true)}
          />
        )}

        {/* The food order in the three groups the kitchen reads it by: pizzas,
            platters, everything else, each line with its count and whether the
            package covers it. */}
        <FoodOrder lines={foodLines} pizzaNote={hasPizzaItems ? null : pizzaLine} />

        <Section title="Contact">
          <Row label="Phone" value={phone ? <a className="tap" href={`tel:${phone}`}>{phone}</a> : 'Not given'} />
          <Row label="Email" value={email ? <a className="tap" href={`mailto:${email}`}>{email}</a> : 'Not given'} />
        </Section>

        {/* Operators see what the customer pays, because they run the party. Cost and
            profit are the owner's numbers and never leave the admin role. */}
        <Section title="Totals">
          <Row label="Total price" value={formatCurrency(booking.totalPrice)} bold />
          {isAdmin && booking.totalCost != null && (
            <>
              <Row label="Cost" value={formatCurrency(booking.totalCost)} />
              <Row
                label="Profit before bills"
                value={
                  formatCurrency(booking.profit) +
                  (booking.totalPrice > 0 ? ` (${Math.round((booking.profit / booking.totalPrice) * 100)}%)` : '')
                }
                bold
                color={booking.profit >= 0 ? color.success : color.danger}
              />
              {!saved && <ListRow icon="wallet" title="Real profit after bills" onClick={() => setOpen('profit')} />}
            </>
          )}
        </Section>

        {saved ? null : isAdmin ? (
          <Section footer="Cancelling deletes the booking permanently.">
            <ListRow destructive icon="trash" title="Cancel booking" disabled={isBusy} onClick={handleCancel} />
          </Section>
        ) : (
          <p style={font.footnote}>You have view-only access. Ask an administrator to change this booking.</p>
        )}
      </div>

      {isEditing && (
        <EditBookingScreen
          booking={booking}
          onCancel={() => setIsEditing(false)}
          onSaved={async () => {
            setIsEditing(false)
            toast('Changes saved', 'success')
            await load()
            onChanged?.()
          }}
        />
      )}

      {isEditingConsumption && (
        <ConsumptionScreen
          booking={booking}
          onBack={() => setIsEditingConsumption(false)}
          // Recording consumption changes the booking's cost and profit, so the
          // detail behind this screen is stale the moment anything is added.
          onChanged={async () => {
            await load()
            onChanged?.()
          }}
        />
      )}

      {isPickingCrew && crew && (
        <CrewSheet
          bookingId={bookingId}
          title={`Crew · ${customerName || 'Booking'}`}
          assignments={crew}
          needed={booking.girlsNeeded ?? 0}
          onClose={() => setIsPickingCrew(false)}
          onSaved={async () => {
            setIsPickingCrew(false)
            await loadCrew()
            onChanged?.()
          }}
        />
      )}

      {open === 'summary' && <ClientSummarySheet booking={booking} onClose={() => setOpen(null)} />}
      {open === 'profit' && (
        <PartyProfitSheet
          party={{ bookingId: booking.id, customer: customerName, eventDate: booking.eventDate, tierName: booking.tierName, kids: booking.kidsCount }}
          onClose={() => setOpen(null)}
        />
      )}
      {open === 'invitation' && (
        <InvitationScreen
          booking={booking}
          onClose={() => setOpen(null)}
          onMarkSent={(sent) =>
            run(async () => {
              await setInvitationSent(bookingId, sent)
              toast(sent ? 'Invitation marked as sent' : 'Invitation marked as not sent', 'success')
            })
          }
        />
      )}

      {isOrderingFood && (
        <SupplierOrderSheet bookingId={bookingId} onClose={() => setIsOrderingFood(false)} />
      )}

      {reschedule && (
        <Sheet
          title="Reschedule"
          subtitle="Only the date and time change. Everything else stays as it is."
          onClose={() => setReschedule(null)}
          footer={
            <Button full style={{ marginTop: 16 }} onClick={submitReschedule}>
              Save new date
            </Button>
          }
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <Field label="Date">
              <Input
                type="date"
                value={reschedule.date}
                onChange={(e) => setReschedule((r) => ({ ...r, date: e.target.value }))}
              />
            </Field>
            <Field label="Time">
              <Input
                type="time"
                value={reschedule.slot}
                onChange={(e) => setReschedule((r) => ({ ...r, slot: e.target.value }))}
              />
            </Field>
          </div>
        </Sheet>
      )}
    </Screen>
  )
}

const STATUS_OPTIONS = [
  { key: 'pending', label: 'Pending' },
  { key: 'in_plan', label: 'In plan' },
  { key: 'confirmed', label: 'Confirmed' },
]

const STATUS_HINT = {
  pending: 'Came in from the website and still needs a decision.',
  in_plan: 'Penciled in. The date is not final yet.',
  confirmed: 'Locked in. The slot is held and the customer has been told.',
}

function FoodOrder({ lines, pizzaNote }) {
  const groups = FOOD_GROUPS.map((g) => ({ ...g, lines: lines.filter((l) => foodGroupOf(l) === g.key) })).filter(
    (g) => g.lines.length > 0 || (g.key === 'pizza' && pizzaNote),
  )
  if (groups.length === 0) return null

  return (
    <Section title="Food & extras">
      {groups.map((g) => {
        const count = g.lines.reduce((n, l) => n + Number(l.quantity || 0), 0)
        return (
          <div key={g.key} className="ios-row" style={styles.foodGroup}>
            <div style={styles.foodHead}>
              <span style={styles.foodLabel}>{g.label}</span>
              {count > 0 && <span style={font.subhead}>{count}</span>}
            </div>
            {g.lines.map((line) => (
              <div key={line.id} style={styles.foodLine}>
                <span style={styles.qty}>{Number(line.quantity)}×</span>
                <span style={styles.foodName}>{line.name}</span>
                {line.included ? (
                  <span style={font.footnote}>Included</span>
                ) : (
                  <span style={styles.foodPrice}>{formatCurrency(line.lineTotal)}</span>
                )}
              </div>
            ))}
            {/* Older bookings keep their free pizzas only in the notes line. */}
            {g.key === 'pizza' && pizzaNote && (
              <p style={styles.foodNote}>{pizzaNote.replace(/^Пица:\s*/, '')}</p>
            )}
          </div>
        )
      })}
    </Section>
  )
}

/** Who works the party, against how many girls the owner said it needs. */
function CrewSection({ crew, needed, canEdit, onEdit }) {
  const short = needed > 0 && crew.length < needed
  return (
    <Section
      title="Crew"
      action={
        needed > 0 ? (
          <Badge tone={short ? 'warning' : 'success'}>
            {short ? `${crew.length} of ${needed}, ${needed - crew.length} more needed` : `${crew.length} of ${needed}`}
          </Badge>
        ) : null
      }
    >
      {crew.length === 0 ? (
        <p style={font.subhead}>
          Nobody is on this party yet.{needed > 0 ? '' : ' Girls needed is not set.'}
        </p>
      ) : (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {crew.map((a) => (
            <span key={a.id} style={{ ...styles.crewChip, ...(a.isOnTimeOff ? styles.crewChipOff : {}) }}>
              <span style={{ ...styles.crewDot, background: a.staffColorHex || color.muted }} />
              {a.staffName}
              {a.isOnTimeOff && <span style={{ color: color.danger, fontWeight: 600 }}> · day off</span>}
            </span>
          ))}
        </div>
      )}
      {canEdit && (
        <Button variant="tinted" size="small" onClick={onEdit}>
          {crew.length ? 'Change crew' : 'Assign crew'}
        </Button>
      )}
    </Section>
  )
}

function OrderCard({ booking, canEdit, busy, onToggle }) {
  const ready = booking.isOrderComplete === true
  const when = booking.orderCompletedAt
    ? new Date(booking.orderCompletedAt).toLocaleString(undefined, {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      })
    : null

  return (
    <Callout tone={ready ? 'success' : 'warning'} icon={ready ? 'check' : 'phone'}>
      <p style={font.headline}>{ready ? 'Order ready' : 'Needs a call'}</p>
      <p style={{ ...font.subhead, color: color.text }}>
        {ready
          ? when
            ? `Food and extras are settled. Marked ${when}.`
            : 'Food and extras are settled.'
          : canEdit
            ? 'The customer hasn’t finished their order. Call them, then mark it ready.'
            : 'The customer hasn’t finished their order yet.'}
      </p>
      {canEdit && (
        <Button
          size="small"
          variant={ready ? 'quiet' : 'primary'}
          disabled={busy}
          onClick={onToggle}
          style={{ marginTop: 12 }}
        >
          {ready ? 'Reopen order' : 'Mark order ready'}
        </Button>
      )}
    </Callout>
  )
}

function QuickAction({ icon, label, href }) {
  return (
    <a href={href} className="pressable" style={styles.quickAction}>
      <Icon name={icon} size={20} strokeWidth={2} />
      {label}
    </a>
  )
}

const styles = {
  container: { padding: '4px 16px calc(var(--inset-bottom) + 32px)', display: 'flex', flexDirection: 'column', gap: 20 },

  hero: { padding: 20, borderRadius: radius.lg },
  heroTitle: { ...font.title1, overflowWrap: 'anywhere' },
  heroWhen: { ...font.body, marginTop: 2 },
  heroFacts: { display: 'flex', flexWrap: 'wrap', gap: '4px 16px', marginTop: 12, ...font.headline },

  quick: { display: 'flex', gap: 8, marginTop: -8 },
  quickAction: {
    flex: 1,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 48,
    borderRadius: radius.pill,
    background: color.surfaceMuted,
    color: color.text,
    fontSize: size.callout,
    fontWeight: 600,
  },

  notesText: { ...font.body, whiteSpace: 'pre-wrap' },

  foodGroup: { padding: '12px 0' },
  foodHead: { display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 4 },
  foodLabel: { ...font.headline },
  foodLine: { display: 'flex', alignItems: 'baseline', gap: 8, padding: '4px 0' },
  qty: { minWidth: 28, fontSize: size.body, fontWeight: 600, color: color.muted, flexShrink: 0 },
  foodName: { ...font.body, flex: 1, minWidth: 0 },
  foodPrice: { fontSize: size.callout, fontWeight: 600, flexShrink: 0 },
  foodNote: { ...font.body },

  crewChip: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 8,
    padding: '7px 12px',
    borderRadius: radius.pill,
    background: color.surfaceMuted,
    fontSize: size.callout,
    fontWeight: 500,
  },
  crewChipOff: { background: color.dangerSoft },
  crewDot: { width: 9, height: 9, borderRadius: radius.pill, flexShrink: 0 },
}
