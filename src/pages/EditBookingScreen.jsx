import BookingForm from '../components/BookingForm'
import Header from '../components/Header'
import Screen from '../components/Screen'
import { useBackHandler } from '../lib/backStack'
import { confirmLeave } from '../lib/unsaved'

export default function EditBookingScreen({ booking, onSaved, onCancel }) {
  const leave = () => confirmLeave() && onCancel()
  // Back leaves the edit the same way the header's cross does: asking first when
  // something was changed.
  useBackHandler(leave)

  return (
    <Screen kind="modal" level={2} label="Edit booking">
      <Header title="Edit booking" onClose={leave} />
      <BookingForm booking={booking} onSaved={onSaved} />
    </Screen>
  )
}
