import { useEffect, useState } from 'react'
import { serverNow } from './holdStore'

const wholeSecond = () => Math.floor(serverNow() / 1000) * 1000

/** Counts down to a moment from the server. Never below 0. */
export function useSecondsLeft(until: string | null): number {
  const [now, setNow] = useState(wholeSecond)
  useEffect(() => {
    if (!until) return
    const timer = setInterval(() => setNow(wholeSecond()), 250)
    return () => clearInterval(timer)
  }, [until])
  return until ? Math.max(0, Math.floor((Date.parse(until) - now) / 1000)) : 0
}

/** 168 becomes "2:48". */
export const formatSeconds = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
