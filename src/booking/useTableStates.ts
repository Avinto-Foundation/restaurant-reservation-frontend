import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { bookingsApi, type Availability, type StartTime } from '../api/bookings'
import { toApiError, type ApiError } from '../api/errors'
import { lookUp } from '../live/busy'
import { openLive, type BusyTime, type LiveStatus, type LiveTables } from '../live/connection'
import { serverNow } from './holdStore'
import { within } from './within'

/** Give the live updates a moment before we ask the API instead. */
const GRACE_MS = 2000
/** Without live updates: every 10 to 15 seconds, not everybody at once. */
const nextTry = () => 10_000 + Math.random() * 5000
/** Browsers cannot wait longer than 24 days. */
const HALF_DAY = 12 * 60 * 60_000

/** The booking that the guest is changing. It must not be in its own way. */
export interface OwnBooking {
  table: string
  starts_at: string
}

type Tables = NonNullable<Availability['tables']>

interface Known {
  id: string
  answer: Availability | null
  /** The same answer as text, to notice when nothing has changed. */
  text: string
  error: ApiError | null
  /** The open question that this answer has settled. */
  settled: string
}

interface News {
  id: string
  status: LiveStatus
  /** null when the answer of the API is newer. */
  tables: LiveTables | null
}

interface Joined {
  tables: Tables
  /** What only the server can decide, as text. Empty when we are sure. */
  question: string
}

/** Join the API's answer with the live busy lists. */
function join(
  answer: Availability,
  slot: StartTime,
  live: LiveTables,
  settled: string,
  own: OwnBooking | null,
): Joined {
  const doubts: [string, BusyTime[]][] = []
  const found = (answer.tables ?? []).flatMap((table) => {
    const busy = live.get(table.id)
    if (!busy) return [] // Not known, so it is not shown as free.
    // The party does not change here, so the API's "unsuitable" stays right.
    if (table.state === 'unsuitable') return [{ table, isDoubted: false }]
    const isOwn = own?.table === table.id
    const others = isOwn
      ? busy.filter(({ from }) => Date.parse(from) !== Date.parse(own.starts_at))
      : busy
    const { state, doubt } = lookUp(others, slot)
    if (doubt.length) doubts.push([table.id, doubt])
    return [{ table: { ...table, state }, isDoubted: doubt.length > 0 }]
  })
  const question = doubts.length ? JSON.stringify(doubts) : ''
  const isSettled = question === settled
  const answers = new Map(answer.tables?.map(({ id, state }) => [id, state]))
  return {
    question,
    tables: found.map(({ table, isDoubted }) => {
      if (!isDoubted || !isSettled) return table
      // For the API the guest's own booking also counts. The preview decides.
      const state = own?.table === table.id ? 'available' : answers.get(table.id)
      return { ...table, state: state ?? table.state }
    }),
  }
}

const slotOf = (answer: Availability | null, time: string) =>
  answer?.slots.find((slot) => slot.time === time) ?? null

/**
 * Which tables are free at one time. This is the only place that knows how the
 * news arrives. The API gives the start times and which tables fit. Then live
 * updates say what is taken. Without them it asks the API again and again, but
 * never both at once.
 *
 * `tables` is null after a failed request and while the server cannot see the
 * holds. We do not know then what is free, so nothing may be shown as free.
 */
export function useTableStates(
  slug: string,
  date: string,
  time: string,
  partySize: number,
  own: OwnBooking | null = null,
) {
  const id = [slug, date, time, partySize].join(' ')
  const [known, setKnown] = useState<Known | null>(null)
  const [news, setNews] = useState<News | null>(null)
  const askNow = useRef<() => void>(() => {})
  const ownTable = own?.table
  const ownStart = own?.starts_at

  useEffect(() => {
    const mine = ownTable && ownStart ? { table: ownTable, starts_at: ownStart } : null
    let controller = new AbortController()
    let timer: number | undefined
    let isAsking = false
    let status: LiveStatus = 'off'
    let live: LiveTables | null = null
    let answer: Availability | null = null
    let settled = ''

    /** What only the API can tell us now. */
    function question(): string {
      const slot = slotOf(answer, time)
      return answer && slot && live ? join(answer, slot, live, settled, mine).question : ''
    }

    async function ask() {
      window.clearTimeout(timer)
      controller.abort()
      controller = new AbortController()
      const { signal } = controller
      const about = question()
      isAsking = true
      try {
        const next = await within(
          bookingsApi.availability(slug, { date, time, partySize }, signal),
        )
        if (signal.aborted) return
        answer = next
        settled = about
        const text = JSON.stringify(next)
        // Keep the old object when nothing changed: the room is drawn less often.
        setKnown((old) =>
          old?.id === id && old.text === text && old.settled === about
            ? old
            : { id, answer: next, text, error: null, settled: about },
        )
        isAsking = false
        if (status === 'off') {
          live = null
          setNews({ id, status, tables: null })
        } else if (question() !== settled) {
          return void ask() // Something new came while we were asking.
        }
      } catch (caught) {
        if (signal.aborted) return
        isAsking = false
        // The live updates go on without it, once we know the tables.
        if (status === 'off' || !answer) {
          answer = null
          setKnown({ id, answer: null, text: '', error: toApiError(caught), settled: '' })
        }
      }
      plan(nextTry())
    }

    /** Ask again, but only when the live updates do not tell us enough. */
    function plan(wait: number) {
      window.clearTimeout(timer)
      if (isAsking || document.visibilityState !== 'visible') return
      if (status === 'off') timer = window.setTimeout(ask, wait)
      if (status !== 'live') return
      if (!answer || question() !== settled) {
        timer = window.setTimeout(ask, wait)
        return
      }
      // No message says that the start time has passed.
      const slot = slotOf(answer, time)
      if (!slot) return
      const left = Date.parse(slot.starts_at) + 1000 - serverNow()
      const isLater = left > HALF_DAY
      timer = window.setTimeout(
        () => (isLater ? plan(0) : void ask()),
        isLater ? HALF_DAY : left > 0 ? left : 60_000,
      )
    }

    const close = openLive({
      path: `/restaurants/${encodeURIComponent(slug)}/live/`,
      date,
      onTables(tables, isFirst) {
        const isBack = isFirst && live !== null
        live = tables
        setNews({ id, status: 'live', tables })
        // After a break, also the opening hours or the tables can be others.
        const isOtherPlan = answer?.tables?.some((table) => !tables.has(table.id))
        if ((isBack || isOtherPlan) && !isAsking) void ask()
        else if (status === 'live') plan(0)
      },
      onStatus(now) {
        status = now
        setNews((old) => ({ id, status: now, tables: old?.id === id ? old.tables : null }))
        plan(now === 'off' ? GRACE_MS : 0)
      },
    })

    const onVisible = () => plan(GRACE_MS)
    askNow.current = () => void ask()
    void ask()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      close()
      window.clearTimeout(timer)
      controller.abort()
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [id, slug, date, time, partySize, ownTable, ownStart])

  const current = known?.id === id ? known : null
  const answer = current?.answer ?? null
  const { status = 'off', tables: live = null } = news?.id === id ? news : {}
  const isPaused = status === 'paused'
  const slot = slotOf(answer, time)
  const settled = current?.settled ?? ''

  const tables = useMemo(() => {
    if (!answer || isPaused) return null
    if (!live || !slot) return answer.tables
    const mine = ownTable && ownStart ? { table: ownTable, starts_at: ownStart } : null
    return join(answer, slot, live, settled, mine).tables
  }, [answer, isPaused, live, slot, settled, ownTable, ownStart])

  return {
    isLoading: current === null && !isPaused,
    tables,
    slot,
    /** The guest's own booking is already left out of the states. */
    knowsOwn: live !== null,
    /** The server cannot see the holds now. */
    isPaused,
    error: isPaused ? null : (current?.error ?? null),
    refresh: useCallback(() => askNow.current(), []),
  }
}
