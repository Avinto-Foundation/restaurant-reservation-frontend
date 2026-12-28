import { useEffect, useRef, useState } from 'react'

export const wantsLessMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Goes to a new value step by step. With reduced motion it jumps there. */
export function useAnimatedNumber(goal: number, milliseconds: number): number {
  const [value, setValue] = useState(goal)
  const latest = useRef(goal)
  useEffect(() => {
    if (latest.current === goal) return
    const from = latest.current
    let start: number | null = null
    let frame = requestAnimationFrame(function step(now) {
      start ??= now
      const k = wantsLessMotion() ? 1 : Math.min(1, (now - start) / milliseconds)
      latest.current = from + (goal - from) * k
      setValue(latest.current)
      if (k < 1) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [goal, milliseconds])
  return value
}

/** Slow at the start and at the end. */
export const ease = (k: number) => (k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2)
