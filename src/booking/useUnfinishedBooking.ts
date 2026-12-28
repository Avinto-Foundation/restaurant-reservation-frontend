import { bookingsApi, type Booking } from '../api/bookings'
import { useAuth } from '../auth/authContext'
import { serverNow } from './holdStore'
import { useLoad } from './useLoad'
import { useSecondsLeft } from './useSecondsLeft'

/** The guest can still pay for this booking. */
const canStillPay = (booking: Booking) =>
  (booking.status === 'pending_payment' || booking.status === 'payment_failed') &&
  booking.hold_expires_at !== null &&
  Date.parse(booking.hold_expires_at) > serverNow()

/** A booking that waits for its payment. We ask the server, so any tab works. */
export function useUnfinishedBooking(): Booking | null {
  const { user } = useAuth()
  const { data } = useLoad(user ? `unfinished ${user.id}` : null, (signal) =>
    bookingsApi.mine(signal),
  )
  const booking = data?.results.find(canStillPay) ?? null
  const seconds = useSecondsLeft(booking?.hold_expires_at ?? null)
  return seconds > 0 ? booking : null
}
