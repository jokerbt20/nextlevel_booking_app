import BookingForm from '../components/BookingForm'
import Header from '../components/Header'
import Screen from '../components/Screen'
import { useBackHandler } from '../lib/backStack'
import { confirmLeave } from '../lib/unsaved'

/**
 * Creating a booking is a self-contained task, so it comes up over whatever you
 * were looking at. The cross and the back button both leave it, asking first
 * when something was typed.
 */
export default function NewBookingScreen({ onCreated, onCancel, initialDate }) {
  const leave = () => confirmLeave() && onCancel()
  useBackHandler(leave)

  return (
    <Screen kind="modal" level={3} label="New booking">
      <Header title="New booking" onClose={leave} />
      <BookingForm initialDate={initialDate} onSaved={onCreated} />
    </Screen>
  )
}
