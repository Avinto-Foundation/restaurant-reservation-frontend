import type { Booking } from './bookings'
import { request, requestWithHeaders } from './client'
import type { LayoutStatus } from './types'

// For staff and managers. The server finds the restaurant from the login.

export interface Team {
  name: string
  slug: string
  logo: string | null
  timezone: string
  currency: string
  /** Minutes to clean a table before the next guests. */
  turnover_minutes: number
  is_published: boolean
  layout_status: LayoutStatus
  role: 'manager' | 'staff'
}

export interface TeamBooking extends Booking {
  kind: 'booking' | 'walk_in'
}

export interface TableBlock {
  reference: string
  version: number
  status: string
  table: string
  table_number: number
  starts_at: string
  ends_at: string
  reason: string
}

export interface TableNow {
  id: string
  number: number
  floor: number
  state: 'free' | 'reserved_soon' | 'seated' | 'blocked'
  /** The next booking, hold or block of the next 24 hours. */
  next_starts_at: string | null
  booking: TeamBooking | null
  block: TableBlock | null
}

export interface FloorNow {
  /** The time on the restaurant's clock. */
  now: string
  tables: TableNow[]
  /** The server cannot see the holds, so a free table may be held. */
  holdsUnknown: boolean
}

export interface WalkInInput {
  table: string
  party_size: number
  /** Without it, the usual time for this party size. */
  minutes?: number
  contact_name: string
}

export interface BlockInput {
  table: string
  /** Without an offset, so on the restaurant's clock: 2027-01-01T19:30 */
  ends_at: string
  reason: string
}

const booking = (reference: string) => `/manage/bookings/${encodeURIComponent(reference)}`
const onDay = (date: string | null) => (date ? `?date=${date}` : '')

const post = <T>(path: string, body: object) =>
  request<T>(path, { method: 'POST', body, auth: true })

export const teamApi = {
  mine: (signal?: AbortSignal) => request<Team>('/manage/team/', { auth: true, signal }),

  async floorNow(signal?: AbortSignal): Promise<FloorNow> {
    const { body, headers } = await requestWithHeaders<Omit<FloorNow, 'holdsUnknown'>>(
      '/manage/floor-state/',
      { auth: true, signal },
    )
    return { ...body, holdsUnknown: headers.get('X-Holds-Unavailable') === 'true' }
  },

  /** Without a date it is today, on the restaurant's clock. */
  bookings: (date: string | null, signal?: AbortSignal) =>
    request<{ date: string; bookings: TeamBooking[] }>(`/manage/bookings/${onDay(date)}`, {
      auth: true,
      signal,
    }),

  /** The blocks that start on that day. */
  blocks: (date: string | null, signal?: AbortSignal) =>
    request<{ date: string; blocks: TableBlock[] }>(`/manage/blocks/${onDay(date)}`, {
      auth: true,
      signal,
    }),

  seat: (reference: string, version: number) =>
    post<TeamBooking>(`${booking(reference)}/seat/`, { version }),
  finish: (reference: string, version: number) =>
    post<TeamBooking>(`${booking(reference)}/complete/`, { version }),
  noShow: (reference: string, version: number) =>
    post<TeamBooking>(`${booking(reference)}/no-show/`, { version }),
  cancel: (reference: string, version: number, reason: string) =>
    post<TeamBooking>(`${booking(reference)}/cancel/`, { version, reason }),

  walkIn: (input: WalkInInput) => post<TeamBooking>('/manage/walk-ins/', input),
  block: (input: BlockInput) => post<TableBlock>('/manage/blocks/', input),
  unblock: (reference: string, version: number) =>
    post<TableBlock>(`/manage/blocks/${encodeURIComponent(reference)}/unblock/`, { version }),
}
