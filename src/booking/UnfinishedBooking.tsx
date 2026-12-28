import { ButtonLink } from '../components/Button'
import { PixelSticker } from '../components/PixelSticker'
import { formatDate, formatTime } from '../search/search'
import { Clock } from './HoldTimer'
import { useUnfinishedBooking } from './useUnfinishedBooking'
import { bookingPath, dateOf, formatMoney, timeOf } from './visit'
import './notes.css'

/** "Continue to payment", for somebody who left before paying. */
export function UnfinishedBooking() {
  const booking = useUnfinishedBooking()
  if (!booking?.hold_expires_at) return null
  return (
    <section className="note unfinished" aria-label="Unfinished booking">
      <PixelSticker name="held" size={24} />
      <div>
        <p>
          <strong>Table {booking.table_number} is waiting for your deposit.</strong>{' '}
          {formatDate(dateOf(booking.starts_at))}, {formatTime(timeOf(booking.starts_at))},{' '}
          {formatMoney(booking.deposit, booking.currency)}. Time left:{' '}
          <Clock until={booking.hold_expires_at} marks={[60]} />
        </p>
        <ButtonLink to={bookingPath(booking.reference)}>Continue to payment</ButtonLink>
      </div>
    </section>
  )
}
