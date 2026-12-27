/**
 * The last loaded bookings, kept on the phone so they can be read without
 * signal. Reading only: a saved copy is never sent anywhere or edited, because
 * the server may have newer data.
 *
 * It holds customers' names and phone numbers, so signing out removes it.
 */
const LIST = 'nl_saved_bookings'
const DETAILS = 'nl_saved_details'
const MAX_DETAILS = 60

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key))
  } catch {
    return null
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch { /* storage full: the app still works, only without the copy */ }
}

/** No signal or a broken server, as opposed to the server saying no. */
export const isUnreachable = (err) => err?.status === 0 || err?.status >= 500

export const saveBookings = (list) => write(LIST, { at: Date.now(), list })

/** { at, list } or null. */
export const savedBookings = () => read(LIST)

export function saveBooking(booking) {
  const rest = (read(DETAILS) ?? []).filter((d) => d.booking.id !== booking.id)
  write(DETAILS, [{ at: Date.now(), booking }, ...rest].slice(0, MAX_DETAILS))
}

/** One booking: in full if it was opened before, otherwise what the list knew. */
export function savedBooking(id) {
  const full = (read(DETAILS) ?? []).find((d) => d.booking.id === id)
  if (full) return { ...full, isPartial: false }
  const saved = savedBookings()
  const booking = saved?.list?.find((b) => b.id === id)
  return booking ? { at: saved.at, booking, isPartial: true } : null
}

export function clearSaved() {
  try {
    localStorage.removeItem(LIST)
    localStorage.removeItem(DETAILS)
  } catch { /* nothing was stored */ }
}

/** "today at 14:32", "December 26 at 09:10" */
export function savedWhen(at) {
  const d = new Date(at)
  const time = d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  const isToday = d.toDateString() === new Date().toDateString()
  return `${isToday ? 'today' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'long' })} at ${time}`
}
