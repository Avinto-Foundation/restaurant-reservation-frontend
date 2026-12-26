// Undo and redo. We keep whole old versions. That is cheap, because an edit
// makes new objects only for the things that changed and shares the rest.

export interface History<T> {
  past: T[]
  present: T
  future: T[]
  /** Edits with the same key in a row are one step, such as typing a name. */
  key: string | null
}

export const MAX_STEPS = 100

export const startHistory = <T>(present: T): History<T> => ({
  past: [],
  present,
  future: [],
  key: null,
})

export function commit<T>(history: History<T>, next: T, key: string | null = null): History<T> {
  if (next === history.present) return history
  if (key !== null && key === history.key) return { ...history, present: next, future: [] }
  return {
    past: [...history.past, history.present].slice(-MAX_STEPS),
    present: next,
    future: [],
    key,
  }
}

export function undo<T>(history: History<T>): History<T> {
  const previous = history.past.at(-1)
  if (previous === undefined) return history
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
    key: null,
  }
}

export function redo<T>(history: History<T>): History<T> {
  const [next, ...future] = history.future
  if (next === undefined) return history
  return { past: [...history.past, history.present], present: next, future, key: null }
}

/** Swap one version for another everywhere, for example after saving. */
export function replaceVersion<T>(history: History<T>, old: T, next: T): History<T> {
  const swap = (version: T) => (version === old ? next : version)
  return {
    past: history.past.map(swap),
    present: swap(history.present),
    future: history.future.map(swap),
    key: null,
  }
}
