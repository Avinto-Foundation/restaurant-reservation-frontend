import { useCallback, useEffect, useRef, useState } from 'react'
import { getLiveToken } from '../api/client'
import { toApiError, type ApiError } from '../api/errors'
import { teamApi, type FloorNow, type TableBlock, type TeamBooking } from '../api/team'
import { within } from '../booking/within'
import { openLive, type LiveStatus, type LiveTables } from '../live/connection'
import { guestName, LARGE_PARTY, shift } from './rules'

const MAX_ALERTS = 5
/** Changes that come together share one round of requests. */
const TOGETHER_MS = 150
/** Give the live updates a moment before we ask the API instead. */
const GRACE_MS = 2000
/** Without live updates: every 10 to 15 seconds, not everybody at once. */
const nextTry = () => 10_000 + Math.random() * 5000
const CLOCK_MS = 10_000
/** The server says "arriving soon" this long before the time. */
const SOON_MS = 60 * 60_000
const DAY_MS = 24 * 60 * 60_000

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
  /** The server's "now" and our clock when this was loaded. */
  loaded: { now: string; at: number }
  today: Day
  /** Another day that the team looks at. */
  other: Day | null
}

const TEAM_LIVE = '/manage/live/'

/**
 * Everything on the staff screen that changes. This is the only place that
 * knows how the news arrives. Live updates say that something has changed, and
 * then we load the details once. Without them it asks every 10 to 15 seconds
 * while the page is visible. It never does both at once.
 *
 * After a failed request the old news stay, together with the error: the page
 * must say that they can be too old.
 */
export function useStaffFloor(otherDate: string | null, isReady: boolean) {
  const [known, setKnown] = useState<Known | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [isPaused, setIsPaused] = useState(false)
  const [alerts, setAlerts] = useState<Alert[]>([])
  const askNow = useRef<() => Promise<void>>(async () => {})
  /** For each day, the bookings that we have seen, to notice what is new. */
  const seen = useRef(new Map<string, Map<string, TeamBooking['status']>>())
  const lastAlert = useRef(0)

  useEffect(() => {
    if (!isReady) return
    const controller = new AbortController()
    const { signal } = controller
    let timer: number | undefined
    let changeTimer: number | undefined
    /** The round of requests that runs now, and the one after it. */
    let running: Promise<void> | null = null
    let following: Promise<void> | null = null
    let hasFailed = false
    let loaded: Known['loaded'] | null = null
    const live = new Map<'today' | 'other', { status: LiveStatus; tables: LiveTables | null }>()
    /** While it is paused, the server does not hear of changes either. */
    const isLive = () => [...live.values()].every(({ status }) => status === 'live')

    async function loadDay(date: string | null): Promise<Day> {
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

    async function load() {
      window.clearTimeout(timer)
      window.clearTimeout(changeTimer)
      try {
        const [floor, today, other] = await within(
          Promise.all([
            teamApi.floorNow(signal),
            loadDay(null),
            otherDate ? loadDay(otherDate) : null,
          ]),
        )
        if (signal.aborted) return
        loaded = { now: floor.now, at: Date.now() }
        hasFailed = false
        setKnown({ ...floor, loaded, loadedAt: loaded.at, today, other })
        setError(null)
        const news = [today, ...(other && other.date !== today.date ? [other] : [])].flatMap(
          findAlerts,
        )
        if (news.length) setAlerts((old) => [...news.reverse(), ...old].slice(0, MAX_ALERTS))
      } catch (caught) {
        if (signal.aborted) return
        hasFailed = true
        setError(toApiError(caught))
      }
    }

    /** One round at a time. Who asks during a round gets the next one. */
    function ask(): Promise<void> {
      if (signal.aborted) return Promise.resolve()
      if (running) {
        following ??= running.then(() => {
          following = null
          return ask()
        })
        return following
      }
      running = load().finally(() => {
        running = null
        if (!following) plan(nextTry())
      })
      return running
    }

    function plan(wait: number) {
      window.clearTimeout(timer)
      if (signal.aborted || running || document.visibilityState !== 'visible') return
      if (!isLive() || hasFailed) {
        timer = window.setTimeout(ask, wait)
        return
      }
      const next = nextMoment()
      if (next !== null) timer = window.setTimeout(ask, next)
    }

    /**
     * The clock changes a table too, for example to "arriving soon", and no
     * message says so. How long until the next such moment?
     */
    function nextMoment(): number | null {
      if (!loaded) return null
      const now = Date.parse(loaded.now) + Date.now() - loaded.at
      const waits = [...(live.get('today')?.tables?.values() ?? [])]
        .flat()
        .flatMap(({ from, until }) => {
          const start = Date.parse(from)
          return [start - SOON_MS, start, Date.parse(until)]
        })
        .map((moment) => moment + 1000 - now)
        .filter((wait) => wait > 0 && wait < DAY_MS)
      return waits.length ? Math.min(...waits) : null
    }

    function watch(day: 'today' | 'other', date: string | null) {
      const mine: { status: LiveStatus; tables: LiveTables | null } = { status: 'off', tables: null }
      live.set(day, mine)
      return openLive({
        path: TEAM_LIVE,
        date,
        getToken: getLiveToken,
        onTables(tables) {
          mine.tables = tables
          window.clearTimeout(changeTimer)
          changeTimer = window.setTimeout(ask, TOGETHER_MS)
        },
        onStatus(now) {
          mine.status = now
          setIsPaused([...live.values()].some(({ status }) => status === 'paused'))
          // "live" always comes together with tables, which already ask.
          if (now !== 'live') plan(now === 'off' ? GRACE_MS : 0)
        },
      })
    }

    /** Our own clock moves the time on the page, without a request. */
    function tick() {
      if (hasFailed || !loaded) return
      const { now, at } = loaded
      const loadedAt = Date.now()
      setKnown((old) => old && { ...old, now: shift(now, loadedAt - at), loadedAt })
    }

    const closers = [watch('today', null)]
    if (otherDate) closers.push(watch('other', otherDate))
    const onVisible = () => {
      tick()
      plan(GRACE_MS)
    }
    askNow.current = ask
    void ask()
    const clockTimer = window.setInterval(tick, CLOCK_MS)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      controller.abort()
      closers.forEach((close) => close())
      window.clearTimeout(timer)
      window.clearTimeout(changeTimer)
      window.clearInterval(clockTimer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [otherDate, isReady])

  return {
    known,
    /** The server cannot see the holds now. */
    isPaused,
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
