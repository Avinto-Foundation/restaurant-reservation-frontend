import { useSyncExternalStore } from 'react'
import { bookingsApi, type HoldInput, type NewHold } from '../api/bookings'
import type { ApiError } from '../api/errors'
import { seatPath, checkoutPath, type Visit } from './visit'
import { within } from './within'

/**
 * The table that is held for this guest. It is kept in sessionStorage, so it
 * survives a refresh, but other tabs do not see it. After the checkout the
 * table belongs to a booking and this is empty: nothing can release it by
 * mistake.
 */
export interface Hold {
  reference: string
  token: string
  slug: string
  visit: Visit
  tableId: string
  tableNumber: number
  startsAt: string
  endsAt: string
  deposit: string
  currency: string
  expiresAt: string
  extended: boolean
}

const HOLD = 'sweetable.hold'
const CLOCK = 'sweetable.clock'
/** The backend's length of a new hold. Only used to notice a wrong clock. */
const HOLD_MS = 3 * 60_000

const listeners = new Set<() => void>()
let lastText: string | null = null
let lastHold: Hold | null = null

export function getHold(): Hold | null {
  const text = sessionStorage.getItem(HOLD)
  if (text !== lastText) {
    lastText = text
    try {
      lastHold = text ? (JSON.parse(text) as Hold) : null
    } catch {
      lastHold = null
    }
  }
  return lastHold
}

function setHold(hold: Hold | null) {
  if (hold) sessionStorage.setItem(HOLD, JSON.stringify(hold))
  else sessionStorage.removeItem(HOLD)
  listeners.forEach((listener) => listener())
}

/** Change our hold, unless it was replaced or given back meanwhile. */
function updateHold(reference: string, change: Partial<Hold>) {
  const hold = getHold()
  if (hold?.reference === reference) setHold({ ...hold, ...change })
}

export function useHold(): Hold | null {
  return useSyncExternalStore((listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }, getHold)
}

/**
 * The time on the server. The countdown must also be right on a device whose
 * clock is wrong, so we remember the difference when a new hold arrives.
 */
export const serverNow = () => Date.now() + Number(sessionStorage.getItem(CLOCK) ?? 0)

function compareClocks(expiresAt: string) {
  const difference = Date.parse(expiresAt) - HOLD_MS - Date.now()
  // Small differences are only the time the answer needed.
  sessionStorage.setItem(CLOCK, String(Math.abs(difference) > 15_000 ? difference : 0))
}

function toHold(answer: NewHold, slug: string, visit: Visit): Hold {
  return {
    reference: answer.reference,
    token: answer.hold_token,
    slug,
    visit,
    tableId: answer.table,
    tableNumber: answer.table_number,
    startsAt: answer.starts_at,
    endsAt: answer.ends_at,
    deposit: answer.deposit,
    currency: answer.currency,
    expiresAt: answer.hold_expires_at ?? new Date(serverNow() + HOLD_MS).toISOString(),
    extended: answer.hold_extended,
  }
}

/**
 * A hold that we gave back, until the server has said that this is done. A new
 * hold sends its token too. Then the server frees the old table first, whatever
 * request arrives first, and the guest does not lose against their own old hold.
 */
let leaving: { slug: string; token: string } | null = null

async function giveBack(slug: string, reference: string, token: string) {
  const mine = { slug, token }
  leaving = mine
  try {
    await bookingsApi.release(reference, token)
    if (leaving === mine) leaving = null
  } catch {
    // Not a problem for the guest: the hold ends by itself after some minutes,
    // or with their next hold, which sends this token again.
  }
}

/** The guest is on the way from choosing a table to its page. */
let opening: string | null = null

/** Holds are asked one after the other, so that the last choice wins. */
let lastTurn: Promise<unknown> = Promise.resolve()

/**
 * Hold a table, or "any". If this fails, an older hold stays.
 *
 * `isWanted` is asked again when the answer arrives. If the guest has left
 * meanwhile, the table is given back at once and the result is null. There is
 * never a hold that the guest cannot see.
 */
export function holdTable(
  slug: string,
  visit: Visit & { time: string },
  table: string,
  isWanted: () => boolean,
): Promise<Hold | null> {
  const turn = lastTurn.then(() => (isWanted() ? askForHold(slug, visit, table, isWanted) : null))
  lastTurn = turn.catch(() => {})
  return turn
}

async function askForHold(
  slug: string,
  visit: Visit & { time: string },
  table: string,
  isWanted: () => boolean,
): Promise<Hold | null> {
  const old = getHold() ?? leaving
  const input: HoldInput = {
    table,
    date: visit.date,
    time: visit.time,
    party_size: visit.partySize,
  }
  if (old?.slug === slug) input.hold_token = old.token
  const request = bookingsApi.hold(slug, input)
  let answer: NewHold
  try {
    answer = await within(request)
  } catch (error) {
    // After a timeout the answer may still come. Nobody waits for it any more.
    // (After a real problem this does nothing: the request has failed too.)
    request.then((late) => giveBack(slug, late.reference, late.hold_token)).catch(() => {})
    throw error
  }
  leaving = null // The server has released it together with the new hold.
  if (!isWanted()) {
    void giveBack(slug, answer.reference, answer.hold_token)
    return null
  }
  if (answer.hold_expires_at) compareClocks(answer.hold_expires_at)
  const hold = toHold(answer, slug, visit)
  opening = hold.reference
  setHold(hold)
  // The page changes in the same moment. After that, the usual rule counts.
  window.setTimeout(() => {
    opening = null
    releaseIfLeft()
  }, 0)
  return hold
}

/** The server says that this hold is not ours any more. */
export const isLost = ({ status, code }: ApiError) =>
  status === 404 || code === 'hold_expired' || code === 'not_held'

export async function extendHold(hold: Hold) {
  const answer = await bookingsApi.extend(hold.reference, hold.token)
  updateHold(hold.reference, {
    extended: answer.hold_extended,
    expiresAt: answer.hold_expires_at ?? hold.expiresAt,
  })
}

/** The server says that the time is over. */
export const markExpired = (hold: Hold) =>
  updateHold(hold.reference, { expiresAt: new Date(serverNow()).toISOString() })

/** Forget the hold without telling the server: it is a booking now. */
export function holdBecameBooking(hold: Hold) {
  if (getHold()?.reference === hold.reference) setHold(null)
}

/** Give the table back, so that somebody else can take it. */
function releaseHold(hold: Hold) {
  if (getHold()?.reference === hold.reference) setHold(null)
  if (Date.parse(hold.expiresAt) <= serverNow()) return
  void giveBack(hold.slug, hold.reference, hold.token)
}

// While the checkout is on its way we do not know yet if this is still a hold.
let isCheckingOut = false

const isHoldPage = (hold: Hold, path: string) =>
  path === checkoutPath(hold.slug) || path === seatPath(hold.slug, hold.visit)

/**
 * Release the hold when the page is not about the held table any more. It looks
 * at the real address: React can still be busy with an older one.
 */
export function releaseIfLeft() {
  const hold = getHold()
  if (!hold || isCheckingOut || hold.reference === opening) return
  if (!isHoldPage(hold, window.location.pathname + window.location.search)) releaseHold(hold)
}

// The browser can bring back an old page exactly as it was left. The hold may
// be another one now, so look at it again.
window.addEventListener('pageshow', (event) => {
  if (!event.persisted) return
  listeners.forEach((listener) => listener())
  releaseIfLeft()
})

/** Send the checkout. Leaving the page meanwhile cannot release the table. */
export async function duringCheckout<T>(send: () => Promise<T>): Promise<T> {
  isCheckingOut = true
  try {
    return await send()
  } finally {
    isCheckingOut = false
  }
}
