import { useCallback, useEffect, useRef, useState } from 'react'
import { toApiError, type ApiError } from '../api/errors'

interface Answer<T> {
  id: string
  data: T | null
  error: ApiError | null
}

/**
 * Load something once for each key. An answer for an older key is not shown.
 * With the key null, nothing is loaded.
 */
export function useLoad<T>(key: string | null, load: (signal: AbortSignal) => Promise<T>) {
  const [attempt, setAttempt] = useState(0)
  const [answer, setAnswer] = useState<Answer<T> | null>(null)
  const latest = useRef(load)
  useEffect(() => {
    latest.current = load
  })

  const id = key === null ? null : `${key} ${attempt}`
  useEffect(() => {
    if (id === null) return
    const controller = new AbortController()
    latest
      .current(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setAnswer({ id, data, error: null })
      })
      .catch((caught: unknown) => {
        if (!controller.signal.aborted) setAnswer({ id, data: null, error: toApiError(caught) })
      })
    return () => controller.abort()
  }, [id])

  const current = answer && answer.id === id ? answer : null
  return {
    data: current?.data ?? null,
    error: current?.error ?? null,
    reload: useCallback(() => setAttempt((n) => n + 1), []),
  }
}
