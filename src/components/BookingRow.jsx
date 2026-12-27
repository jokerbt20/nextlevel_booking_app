import { formatCurrency, formatTime, girlsLabel, STATUS_LABEL } from '../utils/format'
import { useAuth } from '../contexts/AuthContext'
import { includesInvitation } from '../lib/clientSummary'
import { color, font, radius, size } from '../theme'

export const bookingName = (b) =>
  [b.customerName, b.customerLastName].filter(Boolean).join(' ') || 'Unknown customer'

/** "Georgina turns 9", or whatever part of that is known. */
export const partyTitle = (b) =>
  b.kidName ? (b.kidAge != null ? `${b.kidName} turns ${b.kidAge}` : `${b.kidName}’s party`) : bookingName(b)

/** Not confirmed yet: red stripes, the web calendar's mark for "call to confirm". */
const UNCONFIRMED = `repeating-linear-gradient(135deg, ${color.danger} 0 3px, ${color.dangerSoft} 3px 6px)`

/** The bar beside a party: its package colour, or red stripes until it is confirmed. */
export const partyBar = (accent, confirmed) => (confirmed ? accent || color.faint : UNCONFIRMED)

/** For `className="party-light"`: the one party in focus, lit in its package colour. */
export const partyLight = (accent) => ({ '--glow': accent || '#8e8e93' })

/** "PRO · 18 kids · 10 adults · 3 girls" */
export function partyLine(b) {
  return [
    b.tierName,
    b.kidsCount != null ? `${b.kidsCount} kids` : null,
    b.adultsCount > 0 ? `${b.adultsCount} adults` : null,
    girlsLabel(b.suggestedCrew),
  ]
    .filter(Boolean)
    // A number never wraps away from what it counts.
    .map((part) => part.replace(/ /g, '\u00a0'))
    .join('\u00a0· ')
}

/**
 * Where the party stands, in words: red when it is not confirmed, orange when
 * someone still has to call or send the package's invitation, green when there is
 * nothing left to do. Only an Admin can send one, so only they are told.
 */
export function BookingState({ booking, upcoming = true, showCall = true, style }) {
  const { isAdmin } = useAuth()
  const confirmed = booking.status === 'confirmed'
  const invite = upcoming && confirmed && isAdmin && booking.invitationSent === false && includesInvitation(booking.tierName)
  const call = upcoming && booking.isOrderComplete !== true
  const words = []
  if (!confirmed) words.push([STATUS_LABEL[booking.status] ?? booking.status, color.danger])
  if (call && showCall) words.push(['Needs call', color.warning])
  if (invite) words.push(['No invitation', color.warning])
  if (confirmed && !call && !invite && upcoming) words.push(['Ready', color.success])
  if (words.length === 0) return null
  return (
    <span style={{ ...styles.states, ...style }}>
      {words.map(([word, ink]) => (
        <span key={word} style={{ color: ink }}>
          {word}
        </span>
      ))}
    </span>
  )
}

/**
 * A booking as one line of the ledger: start time, the package-colour bar, who
 * and how many, then the price and where it stands. The call list turns off the
 * price and the call word to make room for its Call button.
 */
export default function BookingRow({ booking, onClick, accent, showPrice = true, showCall = true }) {
  const upcoming = !booking.eventDate || new Date(booking.eventDate).getTime() >= Date.now()
  return (
    <button type="button" className="cell-button" style={styles.row} onClick={onClick}>
      <span style={styles.time}>{formatTime(booking.eventDate) ?? 'No time'}</span>
      <span style={{ ...styles.bar, background: partyBar(accent, booking.status === 'confirmed') }} aria-hidden="true" />
      <span style={styles.body}>
        <span style={styles.name}>{bookingName(booking)}</span>
        <span style={styles.meta}>{partyLine(booking)}</span>
      </span>
      <span style={styles.end}>
        {showPrice && <span style={styles.price}>{formatCurrency(booking.totalPrice)}</span>}
        <BookingState booking={booking} upcoming={upcoming} showCall={showCall} />
      </span>
    </button>
  )
}

const styles = {
  row: {
    display: 'flex',
    alignItems: 'stretch',
    gap: 10,
    width: '100%',
    minHeight: 68,
    padding: '12px 14px',
    background: 'transparent',
    border: 'none',
    textAlign: 'left',
    color: color.text,
  },
  time: { minWidth: 42, flexShrink: 0, fontSize: size.callout, lineHeight: '20px', fontWeight: 600 },
  bar: { width: 4, borderRadius: radius.pill, flexShrink: 0 },
  body: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 },
  name: { ...font.headline, overflowWrap: 'break-word' },
  meta: { ...font.footnote },
  end: { flexShrink: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 2 },
  price: { fontSize: size.callout, lineHeight: '20px', fontWeight: 600 },
  states: { display: 'flex', flexDirection: 'column', alignItems: 'flex-end', ...font.footnote, fontWeight: 600 },
}
