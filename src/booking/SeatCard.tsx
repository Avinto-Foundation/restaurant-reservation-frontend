import { useEffect, useRef } from 'react'
import { Button, ButtonLink } from '../components/Button'
import { PixelSticker } from '../components/PixelSticker'
import type { ApiError } from '../api/errors'
import type { Hold } from './holdStore'
import { HoldTimer } from './HoldTimer'
import { isTemporary } from './problems'
import { AREAS, type TableInfo } from './tables'
import { TryAgain } from './TryAgain'
import { useSecondsLeft } from './useSecondsLeft'
import { checkoutPath, formatMoney, formatSeats, hasDeposit } from './visit'

interface Props {
  hold: Hold
  info: TableInfo | undefined
  isBusy: boolean
  error: ApiError | null
  /** After the time is over: try to get the same table again. */
  onHoldAgain: () => void
  onSeeRoom: () => void
}

/** The held table: what it is like, how long it is ours, and what comes next. */
export function SeatCard({ hold, info, isBusy, error, onHoldAgain, onSeeRoom }: Props) {
  const seconds = useSecondsLeft(hold.expiresAt)
  const titleRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => titleRef.current?.focus({ preventScroll: true }), [hold.reference])

  const { features = [], photos = [] } = info?.table ?? {}
  const withDeposit = hasDeposit(hold.deposit)
  const deposit = formatMoney(hold.deposit, hold.currency)

  return (
    <div className="card seat-card">
      <div className="seat-title">
        <h1 ref={titleRef} tabIndex={-1}>
          Table {hold.tableNumber}
        </h1>
        {info?.zone && <PixelSticker name={AREAS[info.zone.kind].sticker} size={36} />}
      </div>
      {features.length > 0 && <p>{features.join(', ')}</p>}
      <dl className="facts">
        {info && (
          <div>
            <dt>Seats</dt>
            <dd>{formatSeats(info.table)}</dd>
          </div>
        )}
        {info && (
          <div>
            <dt>Area</dt>
            <dd>{[info.zone?.name, info.floor.name].filter(Boolean).join(', ')}</dd>
          </div>
        )}
        <div>
          <dt>Deposit</dt>
          <dd>{withDeposit ? deposit : 'None'}</dd>
        </div>
      </dl>
      {photos.length > 0 && (
        <ul className="seat-photos" aria-label={`Photos of table ${hold.tableNumber}`}>
          {photos.map((photo, i) => (
            <li key={photo.id}>
              <a href={photo.image} target="_blank" rel="noreferrer">
                <img
                  src={photo.image}
                  alt={`Table ${hold.tableNumber}, photo ${i + 1} (opens in a new tab)`}
                />
              </a>
            </li>
          ))}
        </ul>
      )}
      {seconds > 0 ? (
        <>
          <HoldTimer hold={hold} />
          <ButtonLink to={checkoutPath(hold.slug)} size="large">
            {withDeposit ? `Book for ${deposit} deposit` : 'Book this table'}
          </ButtonLink>
          {withDeposit && (
            <p className="small muted seat-hint">The deposit comes off your final bill.</p>
          )}
        </>
      ) : (
        <>
          <div className="note note-problem" role="alert">
            <PixelSticker name="held" size={24} />
            <p>
              <strong>Your time ran out.</strong> Table {hold.tableNumber} is open to everybody
              again. You can try to get it back.
            </p>
          </div>
          {error && isTemporary(error) ? (
            <TryAgain error={error} onRetry={onHoldAgain} busy={isBusy} />
          ) : (
            <Button size="large" busy={isBusy} onClick={onHoldAgain}>
              Hold table {hold.tableNumber} again
            </Button>
          )}
          <Button variant="light" onClick={onSeeRoom}>
            Choose another table
          </Button>
        </>
      )}
    </div>
  )
}
