import type { TableNow, TeamBooking } from '../api/team'
import { isWaiting } from '../booking/manage'
import { timeOf } from '../booking/visit'
import type { StickerName } from '../components/pixelArt'
import { formatTime } from '../search/search'

// What the team may do with a booking now. The server has the last word.

const MINUTE = 60_000
const SEAT_EARLY = 60 * MINUTE
const NO_SHOW_AFTER = 15 * MINUTE
/** Our own choice. The API has no setting for it. */
export const LARGE_PARTY = 8

export interface Allowed {
  seat: boolean
  finish: boolean
  noShow: boolean
  cancel: boolean
  /** Why something is not possible yet. */
  hint: string | null
}

export function allowedNow(booking: TeamBooking, table: TableNow | undefined, now: string): Allowed {
  const moment = Date.parse(now)
  const start = Date.parse(booking.starts_at)
  const isConfirmed = booking.status === 'confirmed'
  const isInTime = moment >= start - SEAT_EARLY && moment < Date.parse(booking.ends_at)
  // Other guests can still be there, or the table is blocked.
  const isTableBusy =
    table !== undefined &&
    (table.state === 'blocked' ||
      (table.state === 'seated' && table.booking?.reference !== booking.reference))
  const clock = (at: number) => formatTime(timeOf(shift(booking.starts_at, at - start)))

  let hint: string | null = null
  if (isConfirmed && moment < start - SEAT_EARLY) {
    hint = `You can seat them from ${clock(start - SEAT_EARLY)}, 60 minutes before their time.`
  } else if (isConfirmed && isInTime && isTableBusy) {
    hint = `Table ${booking.table_number} is still ${table.state === 'blocked' ? 'blocked' : 'in use'}. Free it first.`
  } else if (isConfirmed && isInTime && moment < start + NO_SHOW_AFTER) {
    hint = `"No-show" is possible from ${clock(start + NO_SHOW_AFTER)}.`
  } else if (isConfirmed && !isInTime) {
    hint = 'The time of this booking is over.'
  } else if (isWaiting(booking)) {
    hint = 'The guest has not paid the deposit yet, so this is not confirmed.'
  }
  return {
    seat: isConfirmed && isInTime && !isTableBusy,
    finish: booking.status === 'seated',
    noShow: isConfirmed && moment >= start + NO_SHOW_AFTER,
    cancel: isConfirmed || isWaiting(booking),
    hint,
  }
}

/** Move a time such as 2027-01-01T19:30:00+05:45, and stay on its own clock. */
export function shift(moment: string, ms: number): string {
  const [, local, offset] = /^(.{19})(?:\.\d+)?(.*)$/.exec(moment)!
  return new Date(Date.parse(`${local}Z`) + ms).toISOString().slice(0, 19) + offset
}

/**
 * How many minutes new guests can stay before the next booking, with the time
 * to clean the table. A few seconds are left for the way to the server.
 */
export const minutesLeft = (nextStart: string, nowMs: number, turnover: number) =>
  Math.floor((Date.parse(nextStart) - nowMs - 10_000) / MINUTE) - turnover

/** The shortest walk-in that the server takes. */
export const SHORTEST_WALK_IN = 5

export const guestName = (booking: TeamBooking) =>
  booking.contact_name || (booking.kind === 'walk_in' ? 'Walk-in' : 'No name')

/** Finds a name, a phone number written in any way, or a reference. */
export function matches(booking: TeamBooking, search: string): boolean {
  const text = search.trim().toLowerCase()
  if (!text) return true
  const digits = text.replace(/[\s()+-]/g, '')
  return (
    guestName(booking).toLowerCase().includes(text) ||
    booking.reference.toLowerCase().includes(text) ||
    (/^\d{2,}$/.test(digits) && booking.contact_phone.replace(/\D/g, '').includes(digits))
  )
}

export const TABLE_SIGNS: Record<TableNow['state'], { name: string; sticker: StickerName }> = {
  free: { name: 'Free', sticker: 'free' },
  reserved_soon: { name: 'Reserved soon', sticker: 'held' },
  seated: { name: 'Seated', sticker: 'cup' },
  blocked: { name: 'Blocked', sticker: 'blocked' },
}

/**
 * Why the map can be wrong. Without the holds, only a free table is in doubt.
 * Without a connection, every table is.
 */
export type Doubt = 'holds' | 'connection' | null

export const isDoubtful = ({ state }: TableNow, doubt: Doubt) =>
  doubt === 'connection' || (doubt === 'holds' && state === 'free')

/** Guests can be booking this table online now, and we cannot see it. */
export const isUnsure = ({ state }: TableNow, doubt: Doubt) =>
  doubt === 'holds' && state === 'free'

/** The word on the map: "free", "7:45", "seated" or "blocked". "free?" is in doubt. */
export const shortState = (table: TableNow, doubt: Doubt) => {
  if (isUnsure(table, doubt)) return 'not sure'
  const { state, next_starts_at } = table
  const word =
    state === 'reserved_soon' && next_starts_at
      ? formatTime(timeOf(next_starts_at)).slice(0, -3)
      : TABLE_SIGNS[state].name.toLowerCase()
  return isDoubtful(table, doubt) ? `${word}?` : word
}

/** For screen readers: "Table 5, Reserved soon, 7:30 PM, Asha Gurung". */
export const spokenState = (table: TableNow, doubt: Doubt) => {
  const { number, state, next_starts_at, booking } = table
  return [
    `Table ${number}`,
    isUnsure(table, doubt) ? 'Not sure if it is free' : TABLE_SIGNS[state].name,
    state === 'reserved_soon' && next_starts_at && formatTime(timeOf(next_starts_at)),
    booking && booking.status !== 'held' && guestName(booking),
    isDoubtful(table, doubt) && doubt === 'connection' && 'not certain now',
  ]
    .filter(Boolean)
    .join(', ')
}
