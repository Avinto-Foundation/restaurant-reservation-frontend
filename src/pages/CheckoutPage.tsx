import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { bookingsApi, type ContactInput } from '../api/bookings'
import { toApiError, type ApiError } from '../api/errors'
import type { User } from '../api/types'
import { useAuth } from '../auth/authContext'
import { AccountPanel } from '../booking/AccountPanel'
import { BookingShell } from '../booking/BookingShell'
import {
  duringCheckout,
  holdBecameBooking,
  holdTable,
  isLost,
  markExpired,
  releaseIfLeft,
  useHold,
  type Hold,
} from '../booking/holdStore'
import { HoldTimer } from '../booking/HoldTimer'
import { usePlace } from '../booking/place'
import { isTemporary } from '../booking/problems'
import { TableSummary } from '../booking/TableSummary'
import { TryAgain } from '../booking/TryAgain'
import { UnfinishedBooking } from '../booking/UnfinishedBooking'
import { useSecondsLeft } from '../booking/useSecondsLeft'
import {
  bookingPath,
  checkoutPath,
  formatMoney,
  hasDeposit,
  restaurantPath,
  seatPath,
  tablesPath,
} from '../booking/visit'
import { Button, ButtonLink } from '../components/Button'
import { Card } from '../components/Card'
import { Field } from '../components/Field'
import { FormAlert } from '../components/FormAlert'
import { Gingham } from '../components/Gingham'
import { useFocusFirstError } from './useFocusFirstError'
import './CheckoutPage.css'
import './forms.css'

/**
 * What the guest typed. It is kept outside the page, so that choosing another
 * table does not lose it. Another account starts with its own details.
 */
let draft: { userId: number; values: ContactInput } | null = null

const startValues = (user: User): ContactInput =>
  draft?.userId === user.id
    ? draft.values
    : {
        contact_name: user.full_name,
        contact_email: user.email,
        contact_phone: user.phone,
        notes: '',
      }

/** The time is over. The typed details stay for the next try. */
function TimeIsOver({ hold }: { hold: Hold }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)

  async function holdAgain() {
    const { time } = hold.visit
    if (busy || !time) return
    setBusy(true)
    setError(null)
    try {
      const isWanted = () => window.location.pathname === checkoutPath(hold.slug)
      await holdTable(hold.slug, { ...hold.visit, time }, hold.tableId, isWanted)
    } catch (caught) {
      setError(toApiError(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="form">
      <div role="alert">
        <h1>Your time ran out</h1>
        <p>
          Table {hold.tableNumber} is open to everybody again. Your details are saved here, so you
          can quickly try again.
        </p>
      </div>
      {error && isTemporary(error) ? (
        <TryAgain error={error} onRetry={holdAgain} busy={busy} />
      ) : (
        <>
          {error && <FormAlert tone="error">{error.message}</FormAlert>}
          <Button size="large" busy={busy} onClick={holdAgain}>
            {busy ? 'Holding…' : `Hold table ${hold.tableNumber} again`}
          </Button>
        </>
      )}
      <ButtonLink to={tablesPath(hold.slug, hold.visit)} variant="light">
        Choose another table
      </ButtonLink>
    </div>
  )
}

function DetailsForm({ hold, user, onBooked }: {
  hold: Hold
  user: User
  onBooked: (reference: string) => void
}) {
  const [values, setValues] = useState(() => startValues(user))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)
  const formRef = useFocusFirstError(error)
  const deposit = hasDeposit(hold.deposit) && formatMoney(hold.deposit, hold.currency)

  const field = (name: keyof ContactInput) => ({
    name,
    value: values[name],
    onChange: (e: { target: { value: string } }) => {
      const next = { ...values, [name]: e.target.value }
      draft = { userId: user.id, values: next }
      setValues(next)
    },
    error: error?.fields[name],
  })

  async function send() {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const booking = await duringCheckout(() =>
        bookingsApi.checkout(hold.reference, hold.token, values),
      )
      // From now on it is a booking. Forget the hold first, so that nothing
      // tries to release it when the page changes.
      draft = null
      onBooked(booking.reference)
      holdBecameBooking(hold)
    } catch (caught) {
      const problem = toApiError(caught)
      if (isLost(problem)) markExpired(hold)
      setError(problem)
      setBusy(false)
      releaseIfLeft() // The guest may have left while we were waiting.
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    void send()
  }

  const firstName = user.full_name.trim().split(/\s+/)[0]
  return (
    <form className="form" onSubmit={submit} ref={formRef}>
      <h1>{firstName ? `Almost there, ${firstName}` : 'Almost there'}</h1>
      {error && !isTemporary(error) && <FormAlert tone="error">{error.message}</FormAlert>}
      <div className="checkout-pair">
        <Field
          label="Full name"
          autoComplete="name"
          required
          maxLength={150}
          {...field('contact_name')}
        />
        <Field
          label="Phone"
          type="tel"
          autoComplete="tel"
          required
          maxLength={20}
          {...field('contact_phone')}
        />
      </div>
      <Field
        label="Email for your confirmation"
        type="email"
        autoComplete="email"
        required
        {...field('contact_email')}
      />
      <Field
        multiline
        label="Anything we should know? (optional)"
        hint="For example an allergy, or a birthday."
        maxLength={500}
        {...field('notes')}
      />
      {deposit && (
        <div className="checkout-deposit">
          <h2>This table asks for a deposit</h2>
          <p>
            You pay <strong>{deposit}</strong> on the next page and choose how. It comes off your
            final bill. Your booking is confirmed after the payment.
          </p>
        </div>
      )}
      {error && isTemporary(error) && <TryAgain error={error} onRetry={send} busy={busy} />}
      <div className="checkout-buttons">
        <Button type="submit" size="large" busy={busy}>
          {busy ? 'One moment…' : deposit ? 'Continue to payment' : 'Book this table'}
        </Button>
        <ButtonLink to={seatPath(hold.slug, hold.visit)} variant="light" size="large">
          Back
        </ButtonLink>
      </div>
      <p className="small muted">
        You are signed in as {user.email}. The table is not booked until you press the button.
      </p>
    </form>
  )
}

/** Sign in or sign up, then the details. The table stays held meanwhile. */
export function CheckoutPage() {
  const { slug = '' } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const stored = useHold()
  const hold = stored?.slug === slug ? stored : null
  const place = usePlace(slug)
  const seconds = useSecondsLeft(hold?.expiresAt ?? null)
  const [isBooked, setIsBooked] = useState(false)
  const name = place?.restaurant.name ?? ''

  if (!hold || isBooked) {
    return (
      <BookingShell title="Your details" name={name} look="page">
        <div className="tables-message">
          {isBooked ? (
            <p role="status">Opening your booking…</p>
          ) : (
            <>
              <h1>No table is held for you</h1>
              <p role="status">Choose a table first. Then you can book it here.</p>
              <UnfinishedBooking />
              <ButtonLink to={restaurantPath(slug)}>Choose a time and a table</ButtonLink>
            </>
          )}
        </div>
      </BookingShell>
    )
  }

  const deposit = hasDeposit(hold.deposit)
  return (
    <BookingShell
      title="Your details"
      name={name && <Link to={restaurantPath(slug, hold.visit)}>{name}</Link>}
      look="page"
    >
      <div className="checkout-cloth">
        <Gingham foot="var(--sage)" />
      </div>
      <div className="checkout">
        <Card>
          {seconds === 0 ? (
            <TimeIsOver hold={hold} />
          ) : user ? (
            <DetailsForm
              key={user.id}
              hold={hold}
              user={user}
              onBooked={(reference) => {
                setIsBooked(true)
                navigate(bookingPath(reference), { replace: true })
              }}
            />
          ) : (
            <AccountPanel
              title="Who is coming?"
              text={`Sign in or create an account. Table ${hold.tableNumber} stays held for you meanwhile.`}
            />
          )}
        </Card>
        <div className="checkout-side">
          {seconds > 0 && <HoldTimer key={hold.reference} hold={hold} />}
          <TableSummary place={place} visit={{ ...hold, partySize: hold.visit.partySize }}>
            <p className="summary-money">
              <span>Deposit</span>
              <span>{deposit ? formatMoney(hold.deposit, hold.currency) : 'None'}</span>
            </p>
          </TableSummary>
        </div>
      </div>
    </BookingShell>
  )
}
