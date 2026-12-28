import { useCallback, useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router'
import { bookingsApi, type Booking } from '../api/bookings'
import { useAuth } from '../auth/authContext'
import { AccountPanel } from '../booking/AccountPanel'
import { BookingShell } from '../booking/BookingShell'
import { calendarFile, download } from '../booking/calendar'
import { PaymentPanel } from '../booking/PaymentPanel'
import { findTable, usePlace, type Place } from '../booking/place'
import { isTemporary } from '../booking/problems'
import { TableSummary } from '../booking/TableSummary'
import { TryAgain } from '../booking/TryAgain'
import { useLoad } from '../booking/useLoad'
import { useSecondsLeft } from '../booking/useSecondsLeft'
import {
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
import { formatPlace } from '../components/formatPlace'
import { Gingham } from '../components/Gingham'
import { PixelSticker } from '../components/PixelSticker'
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

/** The confirmation, like a ticket. */
function Ticket({ booking, place }: { booking: Booking; place: Place | null }) {
  const found = findTable(place, booking.table)
  const restaurant = place?.restaurant
  const name = restaurant?.name ?? 'the restaurant'
  const date = dateOf(booking.starts_at)
  const isConfirmed = booking.status === 'confirmed'
  const title =
    TITLES[booking.status] ?? greeting(date, restaurant?.timezone ?? 'Asia/Kathmandu')

  function addToCalendar() {
    const file = calendarFile({
      id: booking.reference,
      title: `Table ${booking.table_number} at ${name}`,
      place: restaurant
        ? [name, formatPlace(restaurant.address, restaurant.city)].filter(Boolean).join(', ')
        : name,
      text: `Booking reference ${booking.reference}, ${booking.party_size} guests`,
      startsAt: booking.starts_at,
      endsAt: booking.ends_at,
    })
    download(file, `sweetable-${booking.reference}.ics`)
  }

  return (
    <div className="ticket-page">
      <div className="ticket">
        <div className="ticket-text">
          <h1>{title}</h1>
          {isConfirmed && (
            <p className="ticket-lead" role="status">
              Table {booking.table_number} at {name} is yours. We send the details to{' '}
              {booking.contact_email}.
            </p>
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
            {booking.notes && (
              <div>
                <dt>Your note</dt>
                <dd>{booking.notes}</dd>
              </div>
            )}
          </dl>
          <div className="ticket-buttons">
            {isConfirmed && <Button onClick={addToCalendar}>Add to calendar</Button>}
            <ButtonLink to={restaurantPath(booking.restaurant)} variant="light">
              See the restaurant
            </ButtonLink>
          </div>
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
function Unpaid({ booking, place, onChanged }: {
  booking: Booking
  place: Place | null
  onChanged: () => void
}) {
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
            <PaymentPanel booking={{ ...booking, hold_expires_at: until }} onChanged={onChanged} />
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
  const { reference = '' } = useParams()
  const { user } = useAuth()
  const { data, error, reload } = useLoad(user ? `${user.id} ${reference}` : null, (signal) =>
    bookingsApi.get(reference, signal),
  )
  // Keep showing the booking while it is loaded again.
  const [last, setLast] = useState<{ user: number; booking: Booking } | null>(null)
  if (data && user && data !== last?.booking) setLast({ user: user.id, booking: data })
  const booking =
    data ?? (last && last.user === user?.id && last.booking.reference === reference && !error
      ? last.booking
      : null)
  const place = usePlace(booking?.restaurant ?? null)
  const onChanged = useCallback(() => reload(), [reload])

  // The guest may have paid in another tab or app.
  const isWaiting = booking?.status === 'pending_payment' || booking?.status === 'payment_failed'
  useEffect(() => {
    if (!isWaiting) return
    const check = () => {
      if (document.visibilityState === 'visible') reload()
    }
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [isWaiting, reload])

  return (
    <BookingShell
      title={isWaiting ? 'Pay the deposit' : 'Your booking'}
      name={place?.restaurant.name}
      look="page"
    >
      {!user ? (
        <div className="booking-account">
          <Card>
            <AccountPanel title="Your booking" text="Sign in to see your booking." />
          </Card>
        </div>
      ) : booking && isWaiting ? (
        <Unpaid booking={booking} place={place} onChanged={onChanged} />
      ) : booking ? (
        <Ticket booking={booking} place={place} />
      ) : (
        <div className="tables-message">
          {error && isTemporary(error) ? (
            <TryAgain error={error} onRetry={reload} />
          ) : error ? (
            <>
              <PixelSticker name="held" size={56} />
              <h1>We cannot find this booking</h1>
              <p role="status">
                It may belong to another account, or the time to pay is over. If you have already
                paid, you do not need to do anything: we check it and send you an email.
              </p>
              <ButtonLink to="/restaurants">See all restaurants</ButtonLink>
            </>
          ) : (
            <p role="status">Loading your booking…</p>
          )}
        </div>
      )}
    </BookingShell>
  )
}
