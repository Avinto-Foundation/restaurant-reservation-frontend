import { useEffect, useRef, useState } from 'react'
import type { Scene } from '../room/builder'
import type { Vec3 } from '../room/camera'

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

const POP_MS = 260

/** Pieces that were just placed, for a small "pop". */
export interface Pop {
  ids: string[]
}

/** The size of popping pieces, or null when nothing pops. */
export function usePop(pop: Pop | null): number | null {
  const [state, setState] = useState<{ pop: Pop | null; k: number }>({ pop: null, k: 1 })
  useEffect(() => {
    if (!pop) return
    let start: number | null = null
    let frame = requestAnimationFrame(function step(now) {
      start ??= now
      const k = Math.min(1, (now - start) / POP_MS)
      setState({ pop, k })
      if (k < 1) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [pop])
  if (!pop) return null
  const k = state.pop === pop ? state.k : 0
  // From 85% to a little too big, and back to 100%.
  return k >= 1 ? null : 0.85 + 0.15 * k + 0.12 * Math.sin(k * Math.PI)
}

/** Make a scene bigger or smaller around the middle of each object. */
export function scaleScene(scene: Scene, middle: { x: number; y: number }, size: number): Scene {
  const move = ([x, y, z]: Vec3): Vec3 => [
    middle.x + (x - middle.x) * size,
    middle.y + (y - middle.y) * size,
    z * size,
  ]
  return scene.map((object) => ({
    ...object,
    faces: object.faces.map((face) => ({
      ...face,
      points: face.points.map(move),
      centre: face.centre && move(face.centre),
    })),
  }))
}
