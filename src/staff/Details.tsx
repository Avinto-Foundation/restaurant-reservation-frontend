import { useEffect, useRef, type ReactNode } from 'react'
import type { TableBlock, TableNow, TeamBooking } from '../api/team'
import type { FloorTable } from '../api/types'
import { STATUS_NAMES } from '../booking/manage'
import { dateOf, formatMoney, formatRange, formatSeats, hasDeposit, timeOf } from '../booking/visit'
import { Button } from '../components/Button'
import { Chip } from '../components/Chip'
import { PixelSticker } from '../components/PixelSticker'
import { formatDate, formatGuests, formatTime } from '../search/search'
import { allowedNow, guestName, LARGE_PARTY, TABLE_SIGNS } from './rules'

export type Question =
  | { ask: 'no-show' | 'cancel'; booking: TeamBooking }
  | { ask: 'walk-in' | 'block'; table: string | null }

/** Moves the focus to the details, which also shows them on a phone. */
function Heading({ id, children }: { id: string; children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => ref.current?.focus(), [id])
  return (
    <h2 ref={ref} tabIndex={-1}>
      {children}
    </h2>
  )
}

interface BookingProps {
  booking: TeamBooking
  table: TableNow | undefined
  now: string
  busy: boolean
  onSeat: (booking: TeamBooking) => void
  onFinish: (booking: TeamBooking) => void
  onAsk: (question: Question) => void
}

export function BookingDetails(props: BookingProps) {
  const { booking } = props
  return (
    <section className="staff-details">
      <Heading id={booking.reference}>{guestName(booking)}</Heading>
      <BookingFacts {...props} />
    </section>
  )
}

function BookingFacts({ booking, table, now, busy, onSeat, onFinish, onAsk }: BookingProps) {
  const can = allowedNow(booking, table, now)
  const { contact_phone: phone, currency } = booking
  return (
    <>
      <div className="staff-chips">
        <Chip tone={booking.status === 'seated' ? 'butter' : 'sage'}>
          {STATUS_NAMES[booking.status]}
        </Chip>
        {booking.party_size >= LARGE_PARTY && <Chip>Large party</Chip>}
      </div>
      <dl className="staff-facts">
        <dt>Time</dt>
        <dd>
          {formatDate(dateOf(booking.starts_at))}, {formatRange(booking.starts_at, booking.ends_at)}
        </dd>
        <dt>Table</dt>
        <dd>
          {booking.table_number}, {formatGuests(booking.party_size)}
        </dd>
        {booking.notes && (
          <>
            <dt>Notes</dt>
            <dd>{booking.notes}</dd>
          </>
        )}
        {booking.kind === 'booking' && (
          <>
            <dt>Deposit</dt>
            <dd>
              {hasDeposit(booking.deposit) ? formatMoney(booking.deposit, currency) : 'None'}
            </dd>
          </>
        )}
        {booking.refund_due !== null && hasDeposit(booking.refund_due) && (
          <>
            <dt>Refund</dt>
            <dd>{formatMoney(booking.refund_due, currency)}</dd>
          </>
        )}
        {booking.cancel_reason && (
          <>
            <dt>Reason</dt>
            <dd>{booking.cancel_reason}</dd>
          </>
        )}
        <dt>Reference</dt>
        <dd>{booking.reference}</dd>
      </dl>
      {can.hint && <p className="small">{can.hint}</p>}
      <div className="staff-actions">
        {can.seat && (
          <Button busy={busy} onClick={() => onSeat(booking)}>
            Seat party
          </Button>
        )}
        {can.finish && (
          <Button busy={busy} onClick={() => onFinish(booking)}>
            Finish
          </Button>
        )}
        {phone && (
          <a className="button button-light button-normal" href={`tel:${phone.replace(/[^\d+]/g, '')}`}>
            Call {phone}
          </a>
        )}
        {can.noShow && (
          <Button variant="light" busy={busy} onClick={() => onAsk({ ask: 'no-show', booking })}>
            No-show
          </Button>
        )}
        {can.cancel && (
          <Button variant="light" busy={busy} onClick={() => onAsk({ ask: 'cancel', booking })}>
            Cancel booking
          </Button>
        )}
      </div>
    </>
  )
}

interface TableProps extends Omit<BookingProps, 'booking' | 'table'> {
  table: TableNow
  place: FloorTable | undefined
  /** On the day of today. */
  bookings: TeamBooking[]
  blocks: TableBlock[]
  onUnblock: (block: TableBlock) => void
  onPick: (reference: string) => void
}

export function TableDetails({
  table, place, bookings, blocks, onUnblock, onPick, ...rest
}: TableProps) {
  const { state, booking, block } = table
  const { now, busy, onAsk } = rest
  const isHold = booking?.status === 'held'
  const shown = isHold ? null : booking
  const later = bookings.filter(
    (one) =>
      one.table === table.id &&
      one.reference !== booking?.reference &&
      one.status === 'confirmed' &&
      Date.parse(one.ends_at) > Date.parse(now),
  )
  const allBlocks = [
    ...(block ? [block] : []),
    ...blocks.filter(
      (one) =>
        one.table === table.id &&
        one.reference !== block?.reference &&
        one.status === 'blocked' &&
        Date.parse(one.ends_at) > Date.parse(now),
    ),
  ]
  return (
    <section className="staff-details">
      <Heading id={table.id}>Table {table.number}</Heading>
      <p className="staff-state">
        <PixelSticker name={TABLE_SIGNS[state].sticker} size={20} />
        <strong>{TABLE_SIGNS[state].name}</strong>
        {place && <span>{formatSeats(place)}</span>}
      </p>
      {isHold && (
        <p>
          A guest is booking this table online now, for{' '}
          {formatTime(timeOf(booking.starts_at))}.
        </p>
      )}
      {state === 'free' && (
        <p>
          {table.next_starts_at
            ? `Next in use: ${formatDate(dateOf(table.next_starts_at))}, ${formatTime(timeOf(table.next_starts_at))}.`
            : 'Nothing planned for the next 24 hours.'}
        </p>
      )}
      {shown && (
        <div className="staff-card">
          <h3>{guestName(shown)}</h3>
          <BookingFacts booking={shown} table={table} {...rest} />
        </div>
      )}
      {allBlocks.map((one) => (
        <div key={one.reference} className="staff-card">
          <h3>Blocked</h3>
          <p>
            {formatDate(dateOf(one.starts_at))}, {formatTime(timeOf(one.starts_at))} to{' '}
            {dateOf(one.ends_at) !== dateOf(one.starts_at) && `${formatDate(dateOf(one.ends_at))}, `}
            {formatTime(timeOf(one.ends_at))}
          </p>
          {one.reason && <p>{one.reason}</p>}
          <Button busy={busy} onClick={() => onUnblock(one)}>
            Unblock table
          </Button>
        </div>
      ))}
      {(state === 'free' || state === 'reserved_soon') && (
        <div className="staff-actions">
          <Button
            variant={state === 'free' ? 'solid' : 'light'}
            onClick={() => onAsk({ ask: 'walk-in', table: table.id })}
          >
            Seat walk-in
          </Button>
          <Button variant="light" onClick={() => onAsk({ ask: 'block', table: table.id })}>
            Block table
          </Button>
        </div>
      )}
      {later.length > 0 && (
        <>
          <h3>Later today</h3>
          <ul className="staff-later">
            {later.map((one) => (
              <li key={one.reference}>
                <button type="button" onClick={() => onPick(one.reference)}>
                  {formatTime(timeOf(one.starts_at))}, {guestName(one)},{' '}
                  {formatGuests(one.party_size)}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
