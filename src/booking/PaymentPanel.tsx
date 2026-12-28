import { useEffect, useState } from 'react'
import { bookingsApi, type Booking, type ProviderName } from '../api/bookings'
import { toApiError, type ApiError } from '../api/errors'
import { Button, ButtonLink } from '../components/Button'
import { FormAlert } from '../components/FormAlert'
import { Clock } from './HoldTimer'
import { goToPayment, PROVIDERS, startedProvider } from './payments'
import { isTemporary } from './problems'
import { TryAgain } from './TryAgain'
import { useLoad } from './useLoad'
import { formatMoney, restaurantPath } from './visit'

interface Props {
  booking: Booking & { hold_expires_at: string }
  /** The booking may have changed, so load it again. */
  onChanged: () => void
}

/** What must be paid, how, and how much time is left. */
export function PaymentPanel({ booking, onChanged }: Props) {
  const { reference } = booking
  const { data: options, error: loadError, reload } = useLoad(reference, (signal) =>
    bookingsApi.paymentOptions(reference, signal),
  )
  const [chosen, setChosen] = useState<ProviderName | null>(() => startedProvider(reference))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)

  // Coming back with the browser's Back button can show this page as it was
  // left, still "opening". Make it work again and ask for the news.
  useEffect(() => {
    const onShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return
      setBusy(false)
      onChanged()
    }
    window.addEventListener('pageshow', onShow)
    return () => window.removeEventListener('pageshow', onShow)
  }, [onChanged])

  // Paid in another tab, or too late: the booking itself knows.
  const isOutdated = loadError?.status === 409
  useEffect(() => {
    if (isOutdated) onChanged()
  }, [isOutdated, onChanged])

  const providers = options?.providers ?? []
  const provider = chosen && providers.includes(chosen) ? chosen : (providers[0] ?? null)
  const amount = formatMoney(booking.deposit, booking.currency)
  const hasFailed = booking.status === 'payment_failed'
  const isStarted = !hasFailed && startedProvider(reference) === provider

  async function pay() {
    if (busy || !provider) return
    setBusy(true)
    setError(null)
    try {
      await goToPayment(reference, provider)
      // Stay busy: the browser is opening the other page now.
    } catch (caught) {
      const problem = toApiError(caught)
      setError(problem)
      setBusy(false)
      if (problem.status === 409) onChanged()
    }
  }

  return (
    <div className="form">
      <h1>Pay the deposit</h1>
      {hasFailed && (
        <FormAlert tone="error">
          The last payment did not work, and nothing was booked. You can try again.
        </FormAlert>
      )}
      <p>
        Table {booking.table_number} is kept for you until the time is over. Your booking is
        confirmed after the payment.
      </p>
      <dl className="facts pay-facts">
        <div>
          <dt>Deposit</dt>
          <dd>{amount}</dd>
        </div>
        <div>
          <dt>You pay with</dt>
          <dd>{provider ? PROVIDERS[provider].name : options ? 'Not possible now' : '…'}</dd>
        </div>
        <div>
          <dt>Time left</dt>
          <dd>
            <Clock until={booking.hold_expires_at} marks={[300, 60]} />
          </dd>
        </div>
      </dl>

      {loadError && !isOutdated && (
        <TryAgain error={loadError} onRetry={reload} />
      )}
      {!options && !loadError && <p role="status">Looking for ways to pay…</p>}

      {options && providers.length === 0 && (
        <>
          <FormAlert tone="error">
            You cannot pay online right now, because no payment service is available. Nothing was
            charged. The table is not confirmed and becomes free again when the time is over.
          </FormAlert>
          <Button variant="light" onClick={reload}>
            Check again
          </Button>
          <ButtonLink to={restaurantPath(booking.restaurant)} variant="light">
            Choose a table without a deposit
          </ButtonLink>
        </>
      )}

      {provider && (
        <>
          <fieldset className="pay-ways">
            <legend>How would you like to pay?</legend>
            {providers.map((name) => (
              <label key={name}>
                <input
                  type="radio"
                  name="provider"
                  checked={name === provider}
                  onChange={() => setChosen(name)}
                />
                <span>
                  <strong>{PROVIDERS[name].name}</strong>
                  <span className="small muted">{PROVIDERS[name].text}</span>
                </span>
              </label>
            ))}
          </fieldset>
          {error && isTemporary(error) ? (
            <TryAgain error={error} onRetry={pay} busy={busy} />
          ) : (
            error && <FormAlert tone="error">{error.message}</FormAlert>
          )}
          <Button size="large" busy={busy} onClick={pay}>
            {busy
              ? 'Opening the payment page…'
              : isStarted
                ? 'Continue to payment'
                : `Pay ${amount} with ${provider === 'stripe' ? 'your card' : PROVIDERS[provider].name}`}
          </Button>
          <p className="small muted">
            You pay on the page of {provider === 'stripe' ? 'Stripe' : 'eSewa'}. Sweetable never
            sees your card or password.
          </p>
        </>
      )}
    </div>
  )
}
