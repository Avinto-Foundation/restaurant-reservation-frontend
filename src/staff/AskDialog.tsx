import { useState, type FormEvent } from 'react'
import type { ApiError } from '../api/errors'
import { teamApi, type TeamBooking } from '../api/team'
import { isWaiting } from '../booking/manage'
import { explain } from '../booking/problems'
import { dateOf, formatMoney, formatRange, hasDeposit } from '../booking/visit'
import { Button } from '../components/Button'
import { Dialog } from '../components/Dialog'
import { Field } from '../components/Field'
import { FormAlert } from '../components/FormAlert'
import { formatDate, formatGuests } from '../search/search'
import { guestName } from './rules'

interface Props {
  ask: 'no-show' | 'cancel'
  /** As the team saw it when they clicked. If it is older now, the server says so. */
  booking: TeamBooking
  /** Gives the problem back when it can help to try again. */
  onSend: (send: () => Promise<TeamBooking>, done: string) => Promise<ApiError | null>
  onClose: () => void
}

/** Says what happens to the deposit before the last click. */
export function AskDialog({ ask, booking, onSend, onClose }: Props) {
  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)
  const { reference, version } = booking
  const isCancel = ask === 'cancel'
  const name = guestName(booking)

  async function send(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    if (isCancel && !reason.trim()) return setReasonError('Please write a reason.')
    setBusy(true)
    const problem = await onSend(
      () =>
        isCancel
          ? teamApi.cancel(reference, version, reason.trim())
          : teamApi.noShow(reference, version),
      isCancel ? `The booking of ${name} is cancelled.` : `${name} is marked as a no-show.`,
    )
    setBusy(false)
    if (problem) setError(problem)
    else onClose()
  }

  return (
    <Dialog
      title={isCancel ? 'Cancel this booking?' : 'Mark as no-show?'}
      onClose={() => !busy && onClose()}
      actions={
        <>
          <Button type="submit" form="staff-ask" busy={busy}>
            {busy ? 'One moment…' : isCancel ? 'Cancel booking' : 'They did not come'}
          </Button>
          <Button variant="light" busy={busy} onClick={() => !busy && onClose()}>
            Keep booking
          </Button>
        </>
      }
    >
      <p>
        <strong>{name}</strong>
        <br />
        {formatDate(dateOf(booking.starts_at))}, {formatRange(booking.starts_at, booking.ends_at)}
        <br />
        Table {booking.table_number}, {formatGuests(booking.party_size)}
      </p>
      <p className="staff-money">
        <strong>{moneyText(ask, booking)}</strong>
      </p>
      <form id="staff-ask" noValidate onSubmit={send}>
        {isCancel && (
          <Field
            multiline
            label="Reason"
            hint="The guest gets this in the email."
            maxLength={500}
            value={reason}
            error={reasonError}
            onChange={(event) => {
              setReason(event.target.value)
              setReasonError('')
            }}
          />
        )}
      </form>
      {error && <FormAlert tone="error">{explain(error).text}</FormAlert>}
    </Dialog>
  )
}

function moneyText(ask: Props['ask'], booking: TeamBooking): string {
  const deposit = formatMoney(booking.deposit, booking.currency)
  if (!hasDeposit(booking.deposit)) {
    return 'There is no deposit, so no money moves.'
  }
  if (ask === 'no-show') return `The restaurant keeps the deposit of ${deposit}.`
  if (isWaiting(booking)) {
    return 'The deposit is not paid yet. If the payment still arrives, the guest gets all of it back.'
  }
  return `The guest gets the full deposit of ${deposit} back.`
}
