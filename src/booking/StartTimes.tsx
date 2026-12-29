import { Link } from 'react-router'
import { bookingsApi, type StartTime } from '../api/bookings'
import type { Restaurant } from '../api/types'
import { ButtonLink } from '../components/Button'
import { addDays, formatGuests, formatTime, isBookableDate } from '../search/search'
import { isTemporary } from './problems'
import { TryAgain } from './TryAgain'
import { useLoad } from './useLoad'
import { clockName, formatLongDate, type Visit } from './visit'
import './StartTimes.css'

interface Props {
  restaurant: Restaurant
  visit: Visit
  /** The page where the guest chooses a table for this time. */
  pathFor: (visit: Visit) => string
  /** This page with another date. */
  dayPath: (date: string) => string
  /**
   * While changing a booking: a time that looks full, maybe only because of
   * the guest's own booking. The server decides when they pick their table.
   */
  isMaybeOwn?: (slot: StartTime) => boolean
}

/** The start times of one day. Full ones are shown, but cannot be chosen. */
export function StartTimes({ restaurant, visit, pathFor, dayPath, isMaybeOwn }: Props) {
  const { slug, timezone } = restaurant
  const { date, partySize } = visit
  const { data, error, reload } = useLoad(`${slug} ${date} ${partySize}`, (signal) =>
    bookingsApi.availability(slug, { date, partySize }, signal),
  )

  if (error?.status === 404) {
    return <p>This restaurant does not take online bookings yet. Please come back soon.</p>
  }
  if (error && isTemporary(error)) return <TryAgain error={error} onRetry={reload} />
  if (error) return <p role="alert">{error.message}</p>
  if (!data) return <p role="status">Looking for free times…</p>

  const { slots } = data
  const free = slots.filter((slot) => slot.available)
  const own = slots.filter((slot) => !slot.available && isMaybeOwn?.(slot))
  const chosen = [...free, ...own].find((slot) => slot.time === visit.time)
  const nextDay = addDays(date, 1)

  return (
    <>
      <p role="status" className={free.length ? 'visually-hidden' : undefined}>
        {free.length
          ? `${free.length} free start times`
          : slots.length
            ? `Every ${own.length ? 'other ' : ''}time on ${formatLongDate(date)} is full for ${formatGuests(partySize)}.`
            : `There are no times to book on ${formatLongDate(date)}.`}
      </p>
      {visit.time && !chosen && free.length > 0 && (
        <p>
          <strong>{formatTime(visit.time)} is not available.</strong> Please choose another time.
        </p>
      )}
      {slots.length > 0 && (
        <ul className="start-times" aria-label="Start times">
          {slots.map((slot) => {
            const { time, available } = slot
            const isOwn = own.includes(slot)
            const look = [
              'start-time',
              time === chosen?.time && 'start-time-chosen',
              isOwn && 'start-time-own',
            ]
            return (
              <li key={time}>
                {available || isOwn ? (
                  <Link
                    to={pathFor({ ...visit, time })}
                    className={look.filter(Boolean).join(' ')}
                    aria-current={time === chosen?.time ? 'time' : undefined}
                  >
                    {formatTime(time)}
                    {isOwn && <span>Only your table</span>}
                  </Link>
                ) : (
                  <span className="start-time start-time-full">
                    <s>{formatTime(time)}</s> Full
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <p className="small muted">Times are on the restaurant’s clock ({clockName(timezone)}).</p>
      {chosen && (
        <ButtonLink to={pathFor({ ...visit, time: chosen.time })} size="large">
          Choose a table for {formatTime(chosen.time)}
        </ButtonLink>
      )}
      {free.length === 0 && isBookableDate(nextDay, timezone) && (
        <ButtonLink to={dayPath(nextDay)} replace preventScrollReset variant="light">
          Try the next day
        </ButtonLink>
      )}
    </>
  )
}
