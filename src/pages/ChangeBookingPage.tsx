import type { ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { BookingShell } from '../booking/BookingShell'
import { ChangeReview } from '../booking/ChangeReview'
import { ChangeTables } from '../booking/ChangeTables'
import {
  canChange,
  hasStarted,
  isNearOwn,
  STATUS_NAMES,
  useManaged,
  visitOf,
  type Managed,
} from '../booking/manage'
import type { Place } from '../booking/place'
import { StartTimes } from '../booking/StartTimes'
import { TableSummary } from '../booking/TableSummary'
import { TryAgain } from '../booking/TryAgain'
import { changePath, doorPath, formatLongDate, readVisit, type Visit } from '../booking/visit'
import { VisitFields } from '../booking/VisitFields'
import { ButtonLink } from '../components/Button'
import { Card } from '../components/Card'
import { Gingham } from '../components/Gingham'
import './ChangeBookingPage.css'
import './CheckoutPage.css'

/** The first step: the date, the guests and the time. */
function ChooseTime({ managed, place, visit }: { managed: Managed; place: Place; visit: Visit }) {
  const { door, booking } = managed
  const { restaurant } = place
  const navigate = useNavigate()
  const change = (next: Partial<Visit>) =>
    navigate(changePath(door, { ...visit, ...next }), { replace: true, preventScrollReset: true })

  return (
    <div className="checkout">
      <Card>
        <div className="form">
          <h1>Change your booking</h1>
          <p>
            Choose the date, the guests and the time, or keep them. Then you choose a table. Nothing
            changes before you confirm it at the end.
          </p>
          <VisitFields visit={visit} timezone={restaurant.timezone} onChange={change} />
          <h2>{formatLongDate(visit.date)}</h2>
          <StartTimes
            restaurant={restaurant}
            visit={visit}
            pathFor={(next) => changePath(door, next, 'tables')}
            dayPath={(date) => changePath(door, { ...visit, date })}
            isMaybeOwn={(slot) => isNearOwn(booking, slot)}
          />
          <ButtonLink to={doorPath(door)} variant="light">
            Keep my booking as it is
          </ButtonLink>
        </div>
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
          <p className="small muted">This is your booking now.</p>
        </TableSummary>
      </div>
    </div>
  )
}

/** Change the date, time, guests or table. The steps are in the address. */
export function ChangeBookingPage() {
  const managed = useManaged()
  const { door, booking, place, placeError, reloadPlace } = managed
  const [params] = useSearchParams()

  const page = (content: ReactNode) => (
    <BookingShell title="Change your booking" name={place?.restaurant.name} look="page">
      {content}
    </BookingShell>
  )

  if (!canChange(booking)) {
    return page(
      <div className="tables-message">
        <h1>This booking cannot change any more</h1>
        <p role="status">
          {booking.status === 'confirmed' && hasStarted(booking)
            ? 'The visit has started. Please ask the restaurant.'
            : `Only a confirmed booking can change. This one is now: ${STATUS_NAMES[booking.status].toLowerCase()}.`}
        </p>
        <ButtonLink to={doorPath(door)}>See my booking</ButtonLink>
      </div>,
    )
  }
  if (!place || place.floors.length === 0) {
    return page(
      <div className="tables-message">
        {placeError?.status === 404 || place ? (
          <>
            <h1>This booking cannot change online right now</h1>
            <p role="status">The restaurant does not take online bookings at the moment.</p>
            <ButtonLink to={doorPath(door)}>See my booking</ButtonLink>
          </>
        ) : placeError ? (
          <TryAgain error={placeError} onRetry={reloadPlace} />
        ) : (
          <p role="status">Loading the restaurant…</p>
        )}
      </div>,
    )
  }

  const visit = params.has('date') ? readVisit(params, place.restaurant.timezone) : visitOf(booking)
  const { time } = visit
  const table = params.get('table')
  if (time && !table && params.has('tables')) {
    return (
      <ChangeTables
        key={`${visit.date} ${time} ${visit.partySize}`}
        managed={managed}
        place={place}
        visit={{ ...visit, time }}
      />
    )
  }
  return page(
    <div>
      <div className="checkout-cloth">
        <Gingham foot="var(--sage)" />
      </div>
      {time && table ? (
        <ChangeReview
          key={`${table} ${visit.date} ${time} ${visit.partySize}`}
          managed={managed}
          place={place}
          visit={{ ...visit, time }}
          table={table}
        />
      ) : (
        <ChooseTime managed={managed} place={place} visit={visit} />
      )}
    </div>,
  )
}
