import type { Door } from '../api/bookings'
import { formatDate, formatTime, isBookableDate, isTime, MAX_GUESTS, today } from '../search/search'

/** When and with how many people. Written in the page address. */
export interface Visit {
  /** For example 2027-01-01, on the restaurant's clock. */
  date: string
  partySize: number
  /** For example 19:30. null until the guest has chosen one. */
  time: string | null
}

const DEFAULT_GUESTS = 2

/** Read the address. Values that cannot work are replaced or ignored. */
export function readVisit(params: URLSearchParams, timezone: string): Visit {
  const date = params.get('date') ?? ''
  const time = params.get('time') ?? ''
  const guests = Number(params.get('party_size'))
  return {
    date: isBookableDate(date, timezone) ? date : today(timezone),
    partySize:
      Number.isInteger(guests) && guests >= 1 && guests <= MAX_GUESTS ? guests : DEFAULT_GUESTS,
    time: isTime(time) ? time : null,
  }
}

export function writeVisit({ date, partySize, time }: Visit): string {
  const params = new URLSearchParams({ date, party_size: String(partySize) })
  if (time) params.set('time', time)
  return params.toString()
}

export const restaurantPath = (slug: string, visit?: Visit) =>
  visit ? `/restaurants/${slug}?${writeVisit(visit)}` : `/restaurants/${slug}`
export const tablesPath = (slug: string, visit: Visit) =>
  `/restaurants/${slug}/tables?${writeVisit(visit)}`
/** The same page, showing the view from the held table. */
export const seatPath = (slug: string, visit: Visit) => `${tablesPath(slug, visit)}&seat=1`
export const checkoutPath = (slug: string) => `/restaurants/${slug}/checkout`
export const bookingPath = (reference: string) => `/bookings/${reference}`
/** The booking's page: with a login, or with the secure link from an email. */
export const doorPath = (door: Door) =>
  door.by === 'account' ? bookingPath(door.reference) : `/bookings/link/${encodeURIComponent(door.token)}`

/** The pages for a change. Back and refresh work, because all is in the address. */
export const changePath = (door: Door, visit?: Visit, step?: { table: string } | 'tables') => {
  const path = `${doorPath(door)}/change`
  if (!visit) return path
  const next = step === undefined ? '' : step === 'tables' ? '&tables=1' : `&table=${step.table}`
  return `${path}?${writeVisit(visit)}${next}`
}

// The API writes every time on the restaurant's clock, such as
// 2027-01-01T19:30:00+05:45. Cutting the text keeps that clock. A Date object
// would change it to the clock of the visitor's device.
export const dateOf = (moment: string) => moment.slice(0, 10)
export const timeOf = (moment: string) => moment.slice(11, 16)

/** "7:30 to 9:30 PM", or "11:00 AM to 1:00 PM". */
export function formatRange(startsAt: string, endsAt: string): string {
  const start = formatTime(timeOf(startsAt))
  const end = formatTime(timeOf(endsAt))
  const sameHalf = start.slice(-2) === end.slice(-2)
  return `${sameHalf ? start.slice(0, -3) : start} to ${end}`
}

/** "Fri 1 January 2027" */
export function formatLongDate(date: string): string {
  const [weekday] = formatDate(date).split(' ')
  const rest = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', dateStyle: 'long' })
  return `${weekday} ${rest.format(new Date(`${date}T00:00:00Z`))}`
}

/** "Asia/Kathmandu" becomes "Kathmandu time". */
export const clockName = (timezone: string) =>
  `${(timezone.split('/').pop() ?? timezone).replaceAll('_', ' ')} time`

export const hasDeposit = (amount: string) => Number(amount) > 0

/** "500.00" becomes "NPR 500". */
export function formatMoney(amount: string, currency: string): string {
  const value = Number(amount)
  const digits = Number.isInteger(value) ? 0 : 2
  return `${currency} ${value.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}`
}

export const formatSeats = (table: { min_guests: number; max_guests: number }) =>
  table.min_guests === table.max_guests
    ? `${table.min_guests} ${table.min_guests === 1 ? 'guest' : 'guests'}`
    : `${table.min_guests} to ${table.max_guests} guests`
