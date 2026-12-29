import { useEffect, useRef, useState } from 'react'
import { bookingsApi, type CancelTerms } from '../api/bookings'
import { toApiError, type ApiError } from '../api/errors'
import { Button } from '../components/Button'
import { Dialog } from '../components/Dialog'
import { FormAlert } from '../components/FormAlert'
import { formatGuests } from '../search/search'
import { canCancel, isWaiting, staleBooking, STATUS_NAMES, type Managed } from './manage'
import { isTemporary } from './problems'
import { TryAgain } from './TryAgain'
import { useLoad } from './useLoad'
import { dateOf, formatLongDate, formatMoney, formatRange, hasDeposit } from './visit'
import { within } from './within'

type Props = Pick<Managed, 'door' | 'booking' | 'reload' | 'update'> & { onClose: () => void }

/** Shows what comes back first. Only the last click cancels the booking. */
export function CancelDialog({ door, booking, reload, update, onClose }: Props) {
  const { version, currency } = booking
  const { data, error: loadError, reload: loadAgain } = useLoad(`terms ${version}`, (signal) =>
    within(bookingsApi.previewCancel(door, signal)),
  )
  /** The server's newer terms, after "the refund has changed". */
  const [newer, setNewer] = useState<CancelTerms | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)
  const [firstVersion] = useState(version)

  const loaded = newer?.version === version ? newer : data
  // The terms must belong to the booking that the guest sees here.
  const isOutdated = loaded !== null && loaded.version !== version
  const terms = isOutdated ? null : loaded
  const isRefused = loadError?.status === 409
  useEffect(() => {
    if (isOutdated || isRefused) reload()
  }, [isOutdated, isRefused, reload])

  const isPossible = canCancel(booking) && !isRefused
  const alert = !isPossible
    ? null
    : newer?.version === version
      ? 'The refund has changed. Please check it again.'
      : version !== firstVersion
        ? 'This booking has changed. These are the latest details. Please check them again.'
        : null

  // Move the focus to the news, so that a second Enter cannot confirm it.
  const alertRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (alert) alertRef.current?.focus()
  }, [alert, newer, version])

  async function cancel() {
    if (busy || !terms) return
    setBusy(true)
    setError(null)
    try {
      update(await within(bookingsApi.cancel(door, terms)), 'cancelled')
      onClose()
    } catch (caught) {
      const problem = toApiError(caught)
      const latest = staleBooking(problem)
      const preview = (problem.body as { preview?: CancelTerms } | null)?.preview
      setBusy(false)
      if (latest?.status === 'cancelled') {
        // Our own earlier try did work, or the restaurant was faster.
        update(latest, 'cancelled')
        onClose()
      } else if (latest) {
        update(latest)
      } else if (problem.code === 'refund_changed' && preview) {
        setNewer(preview)
      } else {
        setError(problem)
        if (problem.status === 409) reload()
      }
    }
  }

  const refund = terms ? formatMoney(terms.refund_amount, currency) : ''
  const hasRefund = terms !== null && hasDeposit(terms.refund_amount)

  return (
    <Dialog
      title="Cancel this booking?"
      onClose={() => !busy && onClose()}
      actions={
        <>
          {isPossible && terms && (
            <Button busy={busy} onClick={cancel}>
              {busy
                ? 'Cancelling…'
                : hasRefund
                  ? `Cancel and get ${refund} back`
                  : hasDeposit(terms.deposit_paid)
                    ? 'Cancel without a refund'
                    : 'Cancel booking'}
            </Button>
          )}
          <Button variant="light" busy={busy} onClick={() => !busy && onClose()}>
            {isPossible ? 'Keep my booking' : 'Close'}
          </Button>
        </>
      }
    >
      <div ref={alertRef} tabIndex={-1}>
        {alert && <FormAlert tone="error">{alert}</FormAlert>}
      </div>
      <p>
        <strong>Table {booking.table_number}</strong>
        <br />
        {formatLongDate(dateOf(booking.starts_at))}
        <br />
        {formatRange(booking.starts_at, booking.ends_at)}, {formatGuests(booking.party_size)}
      </p>
      {!isPossible ? (
        <FormAlert tone="error">
          {loadError && isRefused
            ? loadError.message
            : `This booking cannot be cancelled any more. It is now: ${STATUS_NAMES[booking.status].toLowerCase()}.`}
        </FormAlert>
      ) : (
        <>
          <div role="status" className="refund-box">
            {terms ? (
              <RefundText terms={terms} currency={currency} isWaiting={isWaiting(booking)} />
            ) : (
              !loadError && <p>Checking what you get back…</p>
            )}
          </div>
          {loadError && <Problem error={loadError} onRetry={loadAgain} />}
          {error && <Problem error={error} onRetry={cancel} busy={busy} />}
        </>
      )}
    </Dialog>
  )
}

function Problem({ error, onRetry, busy }: {
  error: ApiError
  onRetry: () => void
  busy?: boolean
}) {
  return isTemporary(error) ? (
    <TryAgain error={error} onRetry={onRetry} busy={busy} />
  ) : (
    <FormAlert tone="error">{error.message}</FormAlert>
  )
}

function RefundText({ terms, currency, isWaiting }: {
  terms: CancelTerms
  currency: string
  isWaiting: boolean
}) {
  const { deposit_paid: paid, refund_amount: refund, refund_percent: percent } = terms
  if (!hasDeposit(paid)) {
    return (
      <>
        <p>
          <strong>Nothing comes back, because you have not paid anything.</strong>
        </p>
        {isWaiting && (
          <p>If you have just paid and the payment arrives later, we give all of it back.</p>
        )}
      </>
    )
  }
  if (!hasDeposit(refund)) {
    return (
      <>
        <p>
          <strong>Nothing comes back.</strong>
        </p>
        <p>
          {terms.max_refund_percent === 0
            ? `Your last change was too close to the visit, so your deposit of ${formatMoney(paid, currency)} is not given back.`
            : `It is too close to the visit, so your deposit of ${formatMoney(paid, currency)} is not given back.`}
        </p>
      </>
    )
  }
  return (
    <>
      <p>
        <strong>You get {formatMoney(refund, currency)} back.</strong>
      </p>
      <p>
        This is {percent}% of your deposit of {formatMoney(paid, currency)}. It can take some days
        to arrive.
      </p>
    </>
  )
}
