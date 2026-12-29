import type { ReactNode } from 'react'
import type { TeamBooking } from '../api/team'
import { STATUS_NAMES } from '../booking/manage'
import { timeOf } from '../booking/visit'
import { Chip } from '../components/Chip'
import { formatGuests, formatTime } from '../search/search'
import { guestName, matches } from './rules'

const isOver = ({ status }: TeamBooking) =>
  !['confirmed', 'seated', 'pending_payment', 'payment_failed'].includes(status)

interface Props {
  bookings: TeamBooking[]
  search: string
  /** The next party that arrives. It stands out. */
  nextReference: string | null
  /** What can be done with that party now. */
  nextActions: ReactNode
  onPick: (reference: string) => void
}

/** In the order of time, as the server sends them. What is over goes last. */
export function BookingList({ bookings, search, nextReference, nextActions, onPick }: Props) {
  const found = bookings.filter((booking) => matches(booking, search))
  if (found.length === 0) {
    return (
      <div className="staff-empty">
        <p>
          <strong>{search.trim() ? 'Nobody found' : 'No bookings on this day'}</strong>
        </p>
        <p>
          {search.trim()
            ? 'Try another part of the name, phone number or reference. The search looks at this day only.'
            : 'New ones appear here by themselves. You can still seat walk-ins and block tables.'}
        </p>
      </div>
    )
  }
  const over = found.filter(isOver)
  const rows = (list: TeamBooking[]) => (
    <ul className="staff-bookings">
      {list.map((booking) => (
        <li
          key={booking.reference}
          className={booking.reference === nextReference ? 'is-next' : undefined}
        >
          <button type="button" onClick={() => onPick(booking.reference)}>
            <span className="staff-booking-top">
              <strong>{guestName(booking)}</strong>
              <b>{formatTime(timeOf(booking.starts_at))}</b>
            </span>
            <span>
              Table {booking.table_number}, {formatGuests(booking.party_size)}
            </span>
            {booking.notes && <span className="small staff-notes">{booking.notes}</span>}
            <Chip tone={booking.status === 'seated' ? 'butter' : 'plain'}>
              {booking.reference === nextReference ? 'Arriving next' : STATUS_NAMES[booking.status]}
            </Chip>
          </button>
          {booking.reference === nextReference && nextActions}
        </li>
      ))}
    </ul>
  )
  return (
    <>
      {rows(found.filter((booking) => !isOver(booking)))}
      {over.length > 0 && (
        // A search must not hide what it has found.
        <details className="staff-over" open={search.trim() !== '' || over.length === found.length}>
          <summary>Finished or cancelled ({over.length})</summary>
          {rows(over)}
        </details>
      )}
    </>
  )
}
