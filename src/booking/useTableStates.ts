import { useCallback, useEffect, useRef, useState } from 'react'
import { bookingsApi, type Availability } from '../api/bookings'
import { toApiError, type ApiError } from '../api/errors'
import { within } from './within'

const REFRESH_MS = 10_000

interface Known {
  id: string
  answer: Availability | null
  /** The same answer as text, to notice when nothing has changed. */
  text: string
  error: ApiError | null
}

/**
 * Which tables are free at one time. This is the only place that knows how the
 * news arrives. Now it asks every 10 seconds while the page is visible; live
 * updates can replace that here, and no page has to change.
 *
 * After any failed request `tables` is null. We do not know then what is free,
 * so nothing may be shown as free.
 */
export function useTableStates(slug: string, date: string, time: string, partySize: number) {
  const id = [slug, date, time, partySize].join(' ')
  const [known, setKnown] = useState<Known | null>(null)
  const askNow = useRef<() => void>(() => {})

  useEffect(() => {
    let controller = new AbortController()
    let timer: number | undefined

    async function ask() {
      window.clearTimeout(timer)
      controller.abort()
      controller = new AbortController()
      const { signal } = controller
      try {
        const answer = await within(
          bookingsApi.availability(slug, { date, time, partySize }, signal),
        )
        if (signal.aborted) return
        const text = JSON.stringify(answer)
        // Keep the old object when nothing changed: the room is drawn less often.
        setKnown((old) =>
          old?.id === id && old.text === text ? old : { id, answer, text, error: null },
        )
      } catch (caught) {
        if (signal.aborted) return
        setKnown({ id, answer: null, text: '', error: toApiError(caught) })
      }
      timer = window.setTimeout(askIfVisible, REFRESH_MS)
    }

    function askIfVisible() {
      if (document.visibilityState === 'visible') void ask()
    }

    askNow.current = () => void ask()
    void ask()
    document.addEventListener('visibilitychange', askIfVisible)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
      document.removeEventListener('visibilitychange', askIfVisible)
    }
  }, [id, slug, date, time, partySize])

  const current = known?.id === id ? known : null
  return {
    isLoading: current === null,
    tables: current?.answer?.tables ?? null,
    slot: current?.answer?.slots.find((slot) => slot.time === time) ?? null,
    error: current?.error ?? null,
    refresh: useCallback(() => askNow.current(), []),
  }
}
