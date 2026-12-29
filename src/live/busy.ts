import type { BusyTime } from './connection'

/** One meal at one table. */
export interface Meal {
  starts_at: string
  ends_at: string
  /** The end with the cleaning time. An older server does not send it. */
  blocked_until?: string
}

/** The longest cleaning time that the server allows. */
const LONGEST_CLEANING = 4 * 60 * 60_000

export interface Answer {
  state: 'available' | 'held' | 'booked'
  /**
   * Without `blocked_until` we cannot know if somebody comes while the table
   * is being cleaned. Then this is what decides, and only the server knows.
   */
  doubt: BusyTime[]
}

/**
 * Is this table free for the meal? The same rule as on the server: two times
 * that only touch are fine, and "booked" is stronger than "held".
 */
export function lookUp(busy: BusyTime[], meal: Meal): Answer {
  const start = Date.parse(meal.starts_at)
  const end = Date.parse(meal.blocked_until ?? meal.ends_at)
  const during = (until: number) =>
    busy.filter((one) => Date.parse(one.from) < until && Date.parse(one.until) > start)

  const taken = during(end)
  const doubt = taken.length || meal.blocked_until ? [] : during(end + LONGEST_CLEANING)
  // Never show a table as free when we are not sure.
  const all = [...taken, ...doubt]
  const state = all.some((one) => one.state === 'booked')
    ? 'booked'
    : all.length ? 'held' : 'available'
  return { state, doubt }
}
