import { useSyncExternalStore } from 'react'
import { bookingsApi, type HoldInput, type NewHold } from '../api/bookings'
import { seatPath, checkoutPath, type Visit } from './visit'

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

/** Hold a table, or "any". If this fails, an older hold stays. */
export async function holdTable(
  slug: string,
  visit: Visit & { time: string },
  table: string,
): Promise<Hold> {
  const old = getHold()
  const input: HoldInput = {
    table,
    date: visit.date,
    time: visit.time,
    party_size: visit.partySize,
  }
  if (old?.slug === slug) input.hold_token = old.token
  const answer = await bookingsApi.hold(slug, input)
  if (answer.hold_expires_at) compareClocks(answer.hold_expires_at)
  const hold = toHold(answer, slug, visit)
  setHold(hold)
  return hold
}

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
export async function releaseHold(hold: Hold) {
  if (getHold()?.reference === hold.reference) setHold(null)
  if (Date.parse(hold.expiresAt) <= serverNow()) return
  try {
    await bookingsApi.release(hold.reference, hold.token)
  } catch {
    // Not a problem for the guest: the hold ends by itself after some minutes.
  }
}

// While the checkout is on its way we do not know yet if this is still a hold.
let isCheckingOut = false

const isHoldPage = (hold: Hold, path: string) =>
  path === checkoutPath(hold.slug) || path === seatPath(hold.slug, hold.visit)

/** Release the hold when the page is not about the held table any more. */
export function releaseIfLeft(path = window.location.pathname + window.location.search) {
  const hold = getHold()
  if (hold && !isCheckingOut && !isHoldPage(hold, path)) void releaseHold(hold)
}

/** Send the checkout. Leaving the page meanwhile cannot release the table. */
export async function duringCheckout<T>(send: () => Promise<T>): Promise<T> {
  isCheckingOut = true
  try {
    return await send()
  } finally {
    isCheckingOut = false
  }
}
