import { useCallback, useState } from 'react'
import { useOutletContext } from 'react-router'
import { bookingsApi, type Booking, type BookingStatus, type Door } from '../api/bookings'
import type { ApiError } from '../api/errors'
import { serverNow } from './holdStore'
import type { Place } from './place'
import { useLoad } from './useLoad'
import { dateOf, timeOf, type Visit } from './visit'

// What a guest can do with a booking that they have made.

export const STATUS_NAMES: Record<BookingStatus, string> = {
  held: 'On hold',
  pending_payment: 'Waiting for the deposit',
  payment_failed: 'Payment failed',
  confirmed: 'Confirmed',
  seated: 'At the table',
  completed: 'Finished',
  cancelled: 'Cancelled',
  no_show: 'Missed',
  expired: 'Not booked',
  released: 'Not booked',
}

export const isWaiting = ({ status }: Booking) =>
  status === 'pending_payment' || status === 'payment_failed'

export const hasStarted = ({ starts_at }: Booking) => Date.parse(starts_at) <= serverNow()

/** The same rules as the server, which always has the last word. */
export const canChange = (booking: Booking) =>
  booking.status === 'confirmed' && !hasStarted(booking)

export const canCancel = (booking: Booking) =>
  (booking.status === 'confirmed' || isWaiting(booking)) && !hasStarted(booking)

/** Still to come, or the guests are at the table now. */
export const isComing = (booking: Booking) =>
  booking.status === 'seated' ||
  ((booking.status === 'confirmed' || isWaiting(booking)) &&
    Date.parse(booking.ends_at) > serverNow())

/** The date, time and guests of a booking, on the restaurant's clock. */
export const visitOf = (booking: Booking): Visit & { time: string } => ({
  date: dateOf(booking.starts_at),
  time: timeOf(booking.starts_at),
  partySize: booking.party_size,
})

export const isSameVisit = (a: Visit, b: Visit) =>
  a.date === b.date && a.time === b.time && a.partySize === b.partySize

/** The turnover time after a meal is not in the API. This is more than enough. */
const TURNOVER_MS = 60 * 60_000

/** The guest's own booking can be what keeps a table at this time. */
export const isNearOwn = (booking: Booking, slot: { starts_at: string; ends_at: string }) =>
  Date.parse(slot.starts_at) < Date.parse(booking.ends_at) + TURNOVER_MS &&
  Date.parse(slot.ends_at) + TURNOVER_MS > Date.parse(booking.starts_at)

/** What the guest has just done. */
export type News = 'changed' | 'cancelled' | null

interface Known {
  key: string | null
  booking: Booking
  news: News
}

/**
 * One booking, for its page and for the pages that change it. `update` shows
 * the server's answer to a change at once, without loading again.
 */
export function useBooking(door: Door, userId: number | null) {
  const key =
    door.by === 'link'
      ? `link ${door.token}`
      : userId === null
        ? null
        : `account ${userId} ${door.reference}`
  const { data, error, reload } = useLoad(key, (signal) => bookingsApi.get(door, signal))
  const [seen, setSeen] = useState<Booking | null>(null)
  const [known, setKnown] = useState<Known | null>(null)
  const current = known?.key === key ? known : null
  if (data && data !== seen) {
    setSeen(data)
    // An answer that was on its way during a change can be older.
    if (!current || data.version >= current.booking.version) {
      const isSame = current?.booking.version === data.version
      setKnown({ key, booking: data, news: isSame ? current.news : null })
    }
  }
  const update = useCallback(
    (booking: Booking, news: News = null) => setKnown({ key, booking, news }),
    [key],
  )
  return { booking: current?.booking ?? null, news: current?.news ?? null, error, reload, update }
}

/** What ManagedBooking gives to the pages inside it. */
export interface Managed {
  door: Door
  booking: Booking
  news: News
  place: Place | null
  placeError: ApiError | null
  reloadPlace: () => void
  /** The latest try to load the booking again did not work. */
  error: ApiError | null
  reload: () => void
  update: (booking: Booking, news?: News) => void
}

export const useManaged = () => useOutletContext<Managed>()

/** The latest booking, which the server sends when ours was too old. */
export const staleBooking = (error: ApiError): Booking | null =>
  (error.body as { booking?: Booking } | null)?.booking ?? null
