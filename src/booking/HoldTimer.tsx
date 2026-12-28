import { useState } from 'react'
import { toApiError, type ApiError } from '../api/errors'
import { Button } from '../components/Button'
import { PixelSticker } from '../components/PixelSticker'
import { extendHold, markExpired, type Hold } from './holdStore'
import { isTemporary } from './problems'
import { TryAgain } from './TryAgain'
import { formatSeconds, useSecondsLeft } from './useSecondsLeft'
import './notes.css'

interface ClockProps {
  until: string
  /** Say something when fewer than these seconds are left. */
  marks: number[]
}

/**
 * A countdown. The numbers change every second, but a screen reader hears only
 * the few moments that matter. It can still read the time left when asked.
 */
export function Clock({ until, marks }: ClockProps) {
  const seconds = useSecondsLeft(until)
  const mark = marks.filter((m) => seconds <= m).sort((a, b) => a - b)[0]
  const minutes = Math.floor(seconds / 60)
  const spoken = [
    minutes > 0 && `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`,
    `${seconds % 60} seconds`,
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <>
      <span className="clock" aria-hidden="true">
        {formatSeconds(seconds)}
      </span>
      <span className="visually-hidden">{spoken}</span>
      <span className="visually-hidden" role="status">
        {mark && seconds > 0
          ? `Less than ${mark / 60} ${mark === 60 ? 'minute' : 'minutes'} left.`
          : ''}
      </span>
    </>
  )
}

/** "Yours for 2:48", with the one button for 3 more minutes. */
export function HoldTimer({ hold }: { hold: Hold }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)
  const [wasExtended, setWasExtended] = useState(false)

  async function extend() {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await extendHold(hold)
      setWasExtended(true)
    } catch (caught) {
      const problem = toApiError(caught)
      if (problem.code === 'hold_expired' || problem.status === 404) markExpired(hold)
      else setError(problem)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="note hold-timer">
        <PixelSticker name="held" size={24} />
        <div>
          <p>
            <strong>
              Yours for <Clock until={hold.expiresAt} marks={[60]} />.
            </strong>{' '}
            Nobody else can take it while you decide.
          </p>
          {!hold.extended && (
            <Button variant="light" busy={busy} onClick={extend}>
              3 more minutes
            </Button>
          )}
          <p role="status" className={wasExtended ? 'small' : 'visually-hidden'}>
            {wasExtended ? 'You got 3 more minutes.' : ''}
          </p>
        </div>
      </div>
      {error &&
        (isTemporary(error) ? (
          <TryAgain error={error} onRetry={extend} busy={busy} />
        ) : (
          <p role="alert">{error.message}</p>
        ))}
    </>
  )
}
