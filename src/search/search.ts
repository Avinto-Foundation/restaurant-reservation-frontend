// What a visitor is looking for, and how it is written in the page address.

export interface Slot {
  /** For example 2027-01-01, on the restaurant's clock. */
  date: string
  /** For example 19:30. */
  time: string
  partySize: number
}

export interface Search {
  city: string
  text: string
  /** null means any time. The API wants all three values or none. */
  slot: Slot | null
}

export const MAX_TEXT = 100
export const MAX_DAYS_AHEAD = 365
export const MAX_GUESTS = 20

const DEFAULT_TIME = '19:30'
const DEFAULT_GUESTS = 2
const TIMEZONE = 'Asia/Kathmandu'

/** The date and the time there, such as ["2027-01-01", "18:05"]. */
function nowIn(timezone: string): string[] {
  // The Swedish format happens to be the one the API uses.
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: timezone,
    dateStyle: 'short',
    timeStyle: 'short',
  })
    .format(new Date())
    .split(' ')
}

export const today = (timezone = TIMEZONE) => nowIn(timezone)[0]

export function addDays(date: string, days: number): string {
  const moved = new Date(`${date}T00:00:00Z`)
  moved.setUTCDate(moved.getUTCDate() + days)
  return moved.toISOString().slice(0, 10)
}

/** Dinner today for two, or tomorrow when it is too late for that. */
export function defaultSlot(): Slot {
  const [date, time] = nowIn(TIMEZONE)
  return {
    date: time < DEFAULT_TIME ? date : addDays(date, 1),
    time: DEFAULT_TIME,
    partySize: DEFAULT_GUESTS,
  }
}

export const isTime = (time: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(time)

export function isBookableDate(date: string, timezone = TIMEZONE): boolean {
  if (!/^\d{4}-\d\d-\d\d$/.test(date)) return false
  const parsed = new Date(`${date}T00:00:00Z`)
  // 2027-02-31 has the right form, but it is not a real date.
  if (Number.isNaN(parsed.getTime()) || !parsed.toISOString().startsWith(date)) return false
  const first = today(timezone)
  return date >= first && date <= addDays(first, MAX_DAYS_AHEAD)
}

/** Read the address. Values that cannot work, such as a past date, are ignored. */
export function readSearch(params: URLSearchParams): Search {
  const date = params.get('date') ?? ''
  const time = params.get('time') ?? ''
  const guests = params.get('party_size') ?? ''
  const isComplete =
    isBookableDate(date) &&
    isTime(time) &&
    /^[1-9]\d?$/.test(guests) &&
    Number(guests) <= MAX_GUESTS
  return {
    city: (params.get('city') ?? '').trim().slice(0, MAX_TEXT),
    text: (params.get('search') ?? '').trim().slice(0, MAX_TEXT),
    slot: isComplete ? { date, time, partySize: Number(guests) } : null,
  }
}

/** The page address and the API use the same names. */
export function writeSearch({ city, text, slot }: Search): URLSearchParams {
  const params = new URLSearchParams()
  if (city) params.set('city', city)
  if (text) params.set('search', text)
  if (slot) {
    params.set('date', slot.date)
    params.set('time', slot.time)
    params.set('party_size', String(slot.partySize))
  }
  return params
}

/** The address of the page with every result. */
export function resultsPath(search: Search): string {
  const query = writeSearch(search).toString()
  return query ? `/restaurants?${query}` : '/restaurants'
}

/** "2027-01-01" becomes "Fri 1 Jan". */
export function formatDate(date: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
    .format(new Date(`${date}T00:00:00Z`))
    .replace(',', '')
}

/** "19:30" becomes "7:30 PM". */
export function formatTime(time: string): string {
  const [hours, minutes] = time.split(':')
  const hour = Number(hours)
  return `${hour % 12 || 12}:${minutes} ${hour < 12 ? 'AM' : 'PM'}`
}

export const formatGuests = (count: number) => `${count} ${count === 1 ? 'guest' : 'guests'}`
