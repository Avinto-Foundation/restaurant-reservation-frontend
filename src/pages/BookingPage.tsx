import { useEffect, useMemo, useRef, useState } from 'react'
import type { Booking } from '../api/bookings'
import { BookingShell } from '../booking/BookingShell'
import { calendarFile, download, googleCalendarUrl } from '../booking/calendar'
import { CancelDialog } from '../booking/CancelDialog'
import {
  canCancel,
  canChange,
  isWaiting,
  STATUS_NAMES,
  useManaged,
  type Managed,
} from '../booking/manage'
import { PaymentPanel } from '../booking/PaymentPanel'
import { findTable, type Place } from '../booking/place'
import { TableSummary } from '../booking/TableSummary'
import { TryAgain } from '../booking/TryAgain'
import { useSecondsLeft } from '../booking/useSecondsLeft'
import {
  bookingPath,
  changePath,
  clockName,
  dateOf,
  formatLongDate,
  formatMoney,
  formatRange,
  hasDeposit,
  restaurantPath,
  timeOf,
} from '../booking/visit'
import { Button, ButtonLink } from '../components/Button'
import { Card } from '../components/Card'
import { Chip } from '../components/Chip'
import { FormAlert } from '../components/FormAlert'
import { formatPlace } from '../components/formatPlace'
import { Gingham } from '../components/Gingham'
import type { Camera } from '../room/camera'
import { SceneCanvas } from '../room/SceneCanvas'
import { buildRoom } from '../room/scene'
import { addDays, formatDate, formatTime, today } from '../search/search'
import './BookingPage.css'
import './CheckoutPage.css'

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** "See you Friday!", or with the date when it is not in the next 6 days. */
function greeting(date: string, timezone: string): string {
  const now = today(timezone)
  if (date < now) return 'Thank you for your visit!'
  if (date === now) return 'See you today!'
  if (date === addDays(now, 1)) return 'See you tomorrow!'
  if (date <= addDays(now, 6)) return `See you ${DAYS[new Date(`${date}T00:00:00Z`).getUTCDay()]}!`
  return `See you on ${formatDate(date).split(' ').slice(1).join(' ')}!`
}

/** A small drawing of only this table. */
function TableDrawing({ place, tableId }: { place: Place | null; tableId: string }) {
  const found = findTable(place, tableId)
  const drawing = useMemo(() => {
    if (!found) return null
    const { floor, table } = found
    const [x, y] = [table.x + table.width / 2, table.y + table.height / 2]
    const size = Math.max(table.width, table.height) + 1.6
    const camera: Camera = {
      eye: [x + size * 0.75, y + size * 1.7, size * 1.35],
      target: [x, y, 0.45],
      zoom: 1.55,
    }
    return { scene: buildRoom({ ...floor, tables: [table], items: [] }, { shell: false }), camera }
  }, [found])
  return (
    <div className="ticket-drawing">{drawing && <SceneCanvas {...drawing} />}</div>
  )
}

const TITLES: Partial<Record<Booking['status'], string>> = {
  seated: 'Enjoy your meal!',
  completed: 'Thank you for your visit!',
  cancelled: 'This booking is cancelled',
  no_show: 'We missed you',
}

/** What happens with the deposit of a cancelled booking. */
function cancelledText({ deposit, refund_due, currency }: Booking): string {
  if (!hasDeposit(deposit)) return 'There was no deposit, so there is nothing to give back.'
  return hasDeposit(refund_due ?? '0')
    ? `You get ${formatMoney(refund_due!, currency)} back. It can take some days to arrive.`
    : 'No money comes back.'
}

/** The confirmation, like a ticket. */
function Ticket({ managed, onCancel }: { managed: Managed; onCancel: () => void }) {
  const { booking, place, door, news, update } = managed
  const titleRef = useRef<HTMLHeadingElement>(null)
  // The button that had the focus is gone after a change or a cancellation.
  useEffect(() => {
    if (news) titleRef.current?.focus()
  }, [news])
  const found = findTable(place, booking.table)
  const restaurant = place?.restaurant
  const name = restaurant?.name ?? 'the restaurant'
  const date = dateOf(booking.starts_at)
  const isConfirmed = booking.status === 'confirmed'
  const title =
    TITLES[booking.status] ?? greeting(date, restaurant?.timezone ?? 'Asia/Kathmandu')

  const event = {
    title: `Table ${booking.table_number} at ${name}`,
    place: restaurant
      ? [name, formatPlace(restaurant.address, restaurant.city)].filter(Boolean).join(', ')
      : name,
    text: `Booking reference ${booking.reference}`,
    startsAt: booking.starts_at,
    endsAt: booking.ends_at,
  }

  function downloadEvent() {
    const file = calendarFile({
      ...event,
      id: booking.reference,
      text: `${event.text}, ${booking.party_size} guests`,
    })
    download(file, `sweetable-${booking.reference}.ics`)
  }

  return (
    <div className="ticket-page">
      <div className="ticket">
        <div className="ticket-text">
          {news && (
            <FormAlert tone="success">
              {news === 'changed' ? 'Your booking is changed.' : 'Your booking is cancelled.'} We
              send an email to {booking.contact_email}.
            </FormAlert>
          )}
          <h1 ref={titleRef} tabIndex={-1}>
            {title}
          </h1>
          <p>
            <Chip tone={isConfirmed ? 'sage' : undefined}>
              Status: {STATUS_NAMES[booking.status]}
            </Chip>
          </p>
          {isConfirmed && (
            <p className="ticket-lead">
              Table {booking.table_number} at {name} is yours.
              {!news && ` We send the details to ${booking.contact_email}.`}
            </p>
          )}
          {booking.status === 'cancelled' && (
            <p className="ticket-lead">{cancelledText(booking)}</p>
          )}
          <dl className="ticket-facts">
            <div>
              <dt>When</dt>
              <dd>
                {formatDate(date)}, {formatTime(timeOf(booking.starts_at))}
              </dd>
            </div>
            <div>
              <dt>Guests</dt>
              <dd>{booking.party_size}</dd>
            </div>
            <div>
              <dt>{isConfirmed && hasDeposit(booking.deposit) ? 'Deposit paid' : 'Deposit'}</dt>
              <dd>
                {hasDeposit(booking.deposit)
                  ? formatMoney(booking.deposit, booking.currency)
                  : 'None'}
              </dd>
            </div>
          </dl>
          <dl className="facts">
            <div>
              <dt>Date and time</dt>
              <dd>
                {formatLongDate(date)}, {formatRange(booking.starts_at, booking.ends_at)}
                {restaurant && ` (${clockName(restaurant.timezone)})`}
              </dd>
            </div>
            <div>
              <dt>Table</dt>
              <dd>
                {[`Table ${booking.table_number}`, found?.zone?.name, found?.floor.name]
                  .filter(Boolean)
                  .join(', ')}
              </dd>
            </div>
            {restaurant && (
              <div>
                <dt>Where</dt>
                <dd>{formatPlace(restaurant.address, restaurant.city) || name}</dd>
              </div>
            )}
            <div>
              <dt>Name</dt>
              <dd>{booking.contact_name}</dd>
            </div>
            <div>
              <dt>Phone</dt>
              <dd>{booking.contact_phone}</dd>
            </div>
            {isConfirmed && hasDeposit(booking.deposit) && booking.max_refund_percent < 100 && (
              <div>
                <dt>Refund limit after your change</dt>
                <dd>
                  {booking.max_refund_percent > 0
                    ? `At most ${booking.max_refund_percent}% of the deposit`
                    : 'No refund'}
                </dd>
              </div>
            )}
            {booking.cancel_reason && (
              <div>
                <dt>Reason</dt>
                <dd>{booking.cancel_reason}</dd>
              </div>
            )}
            {booking.notes && (
              <div>
                <dt>Your note</dt>
                <dd>{booking.notes}</dd>
              </div>
            )}
          </dl>
          {isConfirmed && !canChange(booking) && (
            <p>This visit has started. Please ask the restaurant if you need to change anything.</p>
          )}
          <div className="ticket-buttons">
            {canChange(booking) && (
              <ButtonLink to={changePath(door)} onClick={() => update(booking)}>
                Change
              </ButtonLink>
            )}
            {canCancel(booking) && (
              <Button variant="light" onClick={onCancel}>
                Cancel
              </Button>
            )}
            {door.by === 'account' && (
              <ButtonLink to="/bookings" variant="light">
                My bookings
              </ButtonLink>
            )}
            <ButtonLink to={restaurantPath(booking.restaurant)} variant="light">
              See the restaurant
            </ButtonLink>
          </div>
          {isConfirmed && (
            <div role="group" aria-labelledby="calendar">
              <p id="calendar" className="ticket-calendar">
                Add to calendar
              </p>
              <div className="ticket-buttons">
                {/* Google needs the restaurant's name, address and timezone. */}
                {restaurant && (
                  <ButtonLink
                    to={googleCalendarUrl(event, restaurant.timezone)}
                    target="_blank"
                    // This page's address can be a secure link, so Google never gets it.
                    rel="noopener noreferrer"
                    variant="light"
                  >
                    Google Calendar
                    <span className="visually-hidden"> (opens in a new tab)</span>
                  </ButtonLink>
                )}
                <Button variant="light" onClick={downloadEvent}>
                  Apple or Outlook
                </Button>
              </div>
            </div>
          )}
        </div>
        <div className="ticket-stub">
          <TableDrawing place={place} tableId={booking.table} />
          <div>
            <p>Booking reference</p>
            <p className="ticket-reference">{booking.reference}</p>
            {isConfirmed && <p className="small">Show this when you arrive</p>}
          </div>
        </div>
      </div>
    </div>
  )
}

/** Waiting for the deposit. */
function Unpaid({ managed, onCancel }: { managed: Managed; onCancel: () => void }) {
  const { booking, place, door, reload: onChanged } = managed
  const until = booking.hold_expires_at
  const seconds = useSecondsLeft(until)
  return (
    <>
      <div className="checkout-cloth">
        <Gingham foot="var(--sage)" />
      </div>
      <div className="checkout">
        <Card>
          {until && seconds > 0 ? (
            <div className="form">
              {door.by === 'account' ? (
                <PaymentPanel
                  booking={{ ...booking, hold_expires_at: until }}
                  onChanged={onChanged}
                />
              ) : (
                <>
                  <h1>Your deposit is not paid yet</h1>
                  <p>
                    Table {booking.table_number} is kept for you for a few minutes. Sign in to pay
                    the deposit.
                  </p>
                  <ButtonLink to={bookingPath(booking.reference)}>Sign in and pay</ButtonLink>
                </>
              )}
              {canCancel(booking) && (
                <Button variant="light" onClick={onCancel}>
                  Cancel this booking
                </Button>
              )}
            </div>
          ) : (
            <div className="form">
              <div role="alert">
                <h1>The time to pay is over</h1>
                <p>
                  Table {booking.table_number} is open to everybody again. If you have already paid,
                  you do not need to do anything: we check it and send you an email.
                </p>
              </div>
              <Button variant="light" onClick={onChanged}>
                Check my booking again
              </Button>
              <ButtonLink to={restaurantPath(booking.restaurant)}>Choose a table again</ButtonLink>
            </div>
          )}
        </Card>
        <div className="checkout-side">
          <TableSummary
            place={place}
            visit={{
              tableId: booking.table,
              tableNumber: booking.table_number,
              startsAt: booking.starts_at,
              endsAt: booking.ends_at,
              partySize: booking.party_size,
            }}
          >
            <p className="summary-money">
              <span>Deposit today</span>
              <span>{formatMoney(booking.deposit, booking.currency)}</span>
            </p>
          </TableSummary>
        </div>
      </div>
    </>
  )
}

/** One booking: the payment while it is waiting, then the confirmation. */
export function BookingPage() {
  const managed = useManaged()
  const { booking, place, error, reload } = managed
  const [isCancelling, setIsCancelling] = useState(false)
  const waiting = isWaiting(booking)
  const onCancel = () => setIsCancelling(true)

  return (
    <BookingShell
      title={waiting ? 'Pay the deposit' : 'Your booking'}
      name={place?.restaurant.name}
      look="page"
    >
      {error && (
        <div className="booking-problem">
          <TryAgain error={error} onRetry={reload} />
        </div>
      )}
      {waiting ? (
        <Unpaid managed={managed} onCancel={onCancel} />
      ) : (
        <Ticket managed={managed} onCancel={onCancel} />
      )}
      {isCancelling && <CancelDialog {...managed} onClose={() => setIsCancelling(false)} />}
    </BookingShell>
  )
}
