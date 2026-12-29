import { useCallback, useEffect, useRef, useState } from 'react'
import { toApiError, type ApiError } from '../api/errors'
import { teamApi, type FloorNow, type TableBlock, type TeamBooking } from '../api/team'
import { within } from '../booking/within'
import { guestName, LARGE_PARTY } from './rules'

const REFRESH_MS = 10_000
const MAX_ALERTS = 5

/** Something that the team should know about. */
export interface Alert {
  id: number
  kind: 'new' | 'cancelled'
  isLarge: boolean
  name: string
  booking: TeamBooking
}

interface Day {
  date: string
  bookings: TeamBooking[]
  blocks: TableBlock[]
}

interface Known extends FloorNow {
  /** Our own clock at the moment of "now", to know the time in between. */
  loadedAt: number
  today: Day
  /** Another day that the team looks at. */
  other: Day | null
}

/**
 * Everything on the staff screen that changes. This is the only place that
 * knows how the news arrives. Now it asks every 10 seconds while the page is
 * visible; live updates can replace that here, and no component has to change.
 *
 * After a failed request the old news stay, together with the error: the page
 * must say that they can be too old.
 */
export function useStaffFloor(otherDate: string | null, isReady: boolean) {
  const [known, setKnown] = useState<Known | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [alerts, setAlerts] = useState<Alert[]>([])
  const askNow = useRef<() => Promise<void>>(async () => {})
  /** For each day, the bookings that we have seen, to notice what is new. */
  const seen = useRef(new Map<string, Map<string, TeamBooking['status']>>())
  const lastAlert = useRef(0)

  useEffect(() => {
    if (!isReady) return
    let controller = new AbortController()
    let timer: number | undefined

    async function loadDay(date: string | null, signal: AbortSignal): Promise<Day> {
      const [day, { blocks }] = await Promise.all([
        teamApi.bookings(date, signal),
        teamApi.blocks(date, signal),
      ])
      return { ...day, blocks }
    }

    /** Compare a day with the last time. The first time says nothing. */
    function findAlerts({ date, bookings }: Day): Alert[] {
      const before = seen.current.get(date)
      seen.current.set(date, new Map(bookings.map((one) => [one.reference, one.status])))
      if (!before) return []
      return bookings.flatMap((booking) => {
        const old = before.get(booking.reference)
        if (booking.kind !== 'booking' || old === booking.status) return []
        // Without the deposit it is not a booking yet.
        const isNew =
          booking.status === 'confirmed' && (!old || old === 'pending_payment' || old === 'payment_failed')
        const isCancelled = booking.status === 'cancelled' && old !== undefined
        if (!isNew && !isCancelled) return []
        lastAlert.current += 1
        return {
          id: lastAlert.current,
          kind: isNew ? 'new' : 'cancelled',
          isLarge: booking.party_size >= LARGE_PARTY,
          name: guestName(booking),
          booking,
        }
      })
    }

    async function ask() {
      window.clearTimeout(timer)
      controller.abort()
      controller = new AbortController()
      const { signal } = controller
      try {
        const [floor, today, other] = await within(
          Promise.all([
            teamApi.floorNow(signal),
            loadDay(null, signal),
            otherDate ? loadDay(otherDate, signal) : null,
          ]),
        )
        if (signal.aborted) return
        setKnown({ ...floor, loadedAt: Date.now(), today, other })
        setError(null)
        const news = [today, ...(other && other.date !== today.date ? [other] : [])].flatMap(
          findAlerts,
        )
        if (news.length) setAlerts((old) => [...news.reverse(), ...old].slice(0, MAX_ALERTS))
      } catch (caught) {
        if (signal.aborted) return
        controller.abort()
        setError(toApiError(caught))
      }
      timer = window.setTimeout(askIfVisible, REFRESH_MS)
    }

    function askIfVisible() {
      if (document.visibilityState === 'visible') void ask()
    }

    askNow.current = ask
    void ask()
    document.addEventListener('visibilitychange', askIfVisible)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
      document.removeEventListener('visibilitychange', askIfVisible)
    }
  }, [otherDate, isReady])

  return {
    known,
    /** null while another day is loading. */
    day: !known ? null : !otherDate || otherDate === known.today.date
      ? known.today
      : known.other?.date === otherDate ? known.other : null,
    error,
    alerts,
    dismiss: useCallback((id: number) => setAlerts((old) => old.filter((one) => one.id !== id)), []),
    refresh: useCallback(() => askNow.current(), []),
    /** The server's latest answer about one booking: show it at once. It is no news. */
    learn: useCallback((booking: TeamBooking) => {
      const { reference, status } = booking
      for (const day of seen.current.values()) {
        if (day.has(reference)) day.set(reference, status)
      }
      const swap = (old: TeamBooking) => (old.reference === reference ? booking : old)
      const swapIn = (day: Day) => ({ ...day, bookings: day.bookings.map(swap) })
      setKnown(
        (old) =>
          old && {
            ...old,
            today: swapIn(old.today),
            other: old.other && swapIn(old.other),
            tables: old.tables.map((table) =>
              table.booking ? { ...table, booking: swap(table.booking) } : table,
            ),
          },
      )
    }, []),
  }
}

export type StaffFloor = ReturnType<typeof useStaffFloor>
export type KnownFloor = Known
