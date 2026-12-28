import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { bookingsApi, type PaymentResult } from '../api/bookings'
import { toApiError, type ApiError } from '../api/errors'
import { useAuth } from '../auth/authContext'
import { BookingShell } from '../booking/BookingShell'
import { bookingOfPayment, goToPayment, PROVIDERS } from '../booking/payments'
import { isTemporary } from '../booking/problems'
import { TryAgain } from '../booking/TryAgain'
import { useUnfinishedBooking } from '../booking/useUnfinishedBooking'
import { bookingPath, formatMoney } from '../booking/visit'
import { Button, ButtonLink } from '../components/Button'
import { Card } from '../components/Card'
import { FormAlert } from '../components/FormAlert'
import { Gingham } from '../components/Gingham'
import { PixelSticker } from '../components/PixelSticker'
import type { StickerName } from '../components/pixelArt'
import './CheckoutPage.css'

const ASK_AGAIN_MS = 5_000
/** After two minutes the guest can ask by hand. The server goes on checking. */
const MAX_ASKS = 24

/** Ask the server until it knows how the payment ended. */
function usePaymentResult(payment: string, data: string) {
  const [round, setRound] = useState(0)
  const [result, setResult] = useState<PaymentResult | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [isAsking, setIsAsking] = useState(true)

  useEffect(() => {
    const controller = new AbortController()
    let timer: number | undefined
    let asks = 0

    async function ask() {
      asks += 1
      try {
        const answer = await bookingsApi.checkPayment(payment, data, controller.signal)
        if (controller.signal.aborted) return
        setResult(answer)
        setError(null)
        const isWaiting = answer.status === 'created' || answer.status === 'pending'
        if (isWaiting && asks < MAX_ASKS) timer = window.setTimeout(ask, ASK_AGAIN_MS)
        else setIsAsking(false)
      } catch (caught) {
        if (controller.signal.aborted) return
        setError(toApiError(caught))
        setIsAsking(false)
      }
    }

    void ask()
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [payment, data, round])

  return {
    result,
    error,
    isAsking,
    askAgain: () => {
      setIsAsking(true)
      setRound((n) => n + 1)
    },
  }
}

interface Message {
  sticker: StickerName
  title: string
  text: string
}

function messageFor(result: PaymentResult): Message {
  const amount = formatMoney(result.amount, result.currency)
  switch (result.status) {
    case 'created':
    case 'pending':
      return {
        sticker: 'held',
        title: 'We are checking your payment',
        text: `${PROVIDERS[result.provider].name} has not confirmed it yet. This can take a minute. Please do not pay again.`,
      }
    case 'failed':
      return {
        sticker: 'booked',
        title: 'The payment did not work',
        text: 'You were not charged by us and the table is not booked yet. You can try again.',
      }
    case 'needs_review':
      return {
        sticker: 'blocked',
        title: 'We need to look at this payment',
        text: 'Something did not match, so a person will check it. Please do not pay again. The restaurant can help you.',
      }
    case 'paid':
      if (result.choose_table) {
        return {
          sticker: 'held',
          title: 'Please choose another table',
          text: `We received ${amount}, but the time was over and the table is taken. We sent you an email with a link to choose a similar table or to get your money back.`,
        }
      }
      if (result.refunded) {
        return {
          sticker: 'small',
          title: 'You get your money back',
          text: `We received ${amount}, but we could not use it for this booking. We give it back and send you an email.`,
        }
      }
      if (['confirmed', 'seated', 'completed'].includes(result.booking_status)) {
        return {
          sticker: 'free',
          title: 'Paid. Your table is booked!',
          text: `We received ${amount}. The details are on their way to your email.`,
        }
      }
      return {
        sticker: 'held',
        title: 'We received your payment',
        text: `We received ${amount}. Please look in your email for the news about your booking.`,
      }
  }
}

/** The provider sends the guest here, also after a failure or a cancelled try. */
export function PaymentReturnPage() {
  const { reference = '' } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  // A "+" in eSewa's text arrives as a space, so turn it back.
  const data = (params.get('data') ?? '').replaceAll(' ', '+')
  const { result, error, isAsking, askAgain } = usePaymentResult(reference, data)
  const unfinished = useUnfinishedBooking()
  const booking = bookingOfPayment(reference) ?? unfinished?.reference ?? null
  const [busy, setBusy] = useState(false)
  const [startError, setStartError] = useState<ApiError | null>(null)

  const isWaiting = result?.status === 'created' || result?.status === 'pending'
  const canRetry =
    (isWaiting || result?.status === 'failed') &&
    ['pending_payment', 'payment_failed'].includes(result?.booking_status ?? '')
  const isTooLate = result?.status !== 'paid' && result?.booking_status === 'expired'

  async function tryAgain() {
    if (!booking || !result || busy) return
    if (!user) return navigate(bookingPath(booking)) // They can sign in there.
    setBusy(true)
    setStartError(null)
    try {
      await goToPayment(booking, result.provider, true)
    } catch (caught) {
      const problem = toApiError(caught)
      setBusy(false)
      // The booking's page knows why it cannot be paid any more.
      if (problem.status === 409) navigate(bookingPath(booking))
      else setStartError(problem)
    }
  }

  const message = result && messageFor(result)
  return (
    <BookingShell title="Your payment" look="page">
      <div className="checkout-cloth">
        <Gingham foot="var(--sage)" />
      </div>
      <div className="payment-result">
        <Card>
          <div className="form">
            <div role="status" className="payment-news">
              <PixelSticker name={message?.sticker ?? 'held'} size={56} />
              <h1>{message?.title ?? (error ? 'We do not know yet' : 'One moment')}</h1>
              {message ? (
                <p>{message.text}</p>
              ) : (
                !error && <p>We are asking how your payment went.</p>
              )}
              {isTooLate && (
                <p>
                  The time to pay is over, so the table is open to everybody again. If you did pay,
                  we find it and send you an email.
                </p>
              )}
            </div>
            {error &&
              (isTemporary(error) ? (
                <TryAgain error={error} onRetry={askAgain} busy={isAsking} />
              ) : (
                <FormAlert tone="error">
                  {error.status === 404 ? 'We do not know this payment.' : error.message}
                </FormAlert>
              ))}
            {startError &&
              (isTemporary(startError) ? (
                <TryAgain error={startError} onRetry={tryAgain} busy={busy} />
              ) : (
                <FormAlert tone="error">{startError.message}</FormAlert>
              ))}
            {result?.status === 'paid' && booking && (
              <ButtonLink to={bookingPath(booking)} size="large" replace>
                See my booking
              </ButtonLink>
            )}
            {isWaiting && !isAsking && !error && (
              <Button onClick={askAgain}>Check again</Button>
            )}
            {canRetry && booking && (
              <>
                <Button
                  size={result?.status === 'failed' ? 'large' : 'normal'}
                  variant={result?.status === 'failed' ? 'solid' : 'light'}
                  busy={busy}
                  onClick={tryAgain}
                >
                  {result?.status === 'failed' ? 'Try again' : 'I did not pay. Try again'}
                </Button>
                <ButtonLink to={bookingPath(booking)} variant="light">
                  Choose another way to pay
                </ButtonLink>
              </>
            )}
            {(!booking || isTooLate) && !isAsking && (
              <ButtonLink to="/restaurants" variant="light">
                See all restaurants
              </ButtonLink>
            )}
          </div>
        </Card>
      </div>
    </BookingShell>
  )
}
