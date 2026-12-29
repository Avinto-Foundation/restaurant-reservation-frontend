import { ApiError } from './errors'
import { request } from './client'
import type { Page } from './types'

// Availability, holds, bookings and payments. See the backend README.
// Times such as "2027-01-01T19:30:00+05:45" are on the restaurant's clock.

export interface StartTime {
  /** For example 19:30, on the restaurant's clock. */
  time: string
  starts_at: string
  ends_at: string
  /** `ends_at` plus the cleaning time. An older server does not send it. */
  blocked_until?: string
  available: boolean
}

export interface BookableTable {
  id: string
  number: number
  floor: number
  zone: string | null
  min_guests: number
  max_guests: number
  is_premium: boolean
  /** Money as text. "0.00" means no deposit. */
  deposit: string
}

export type TableAnswer = 'available' | 'held' | 'booked' | 'unsuitable'

export interface Availability {
  date: string
  party_size: number
  timezone: string
  slots: StartTime[]
  /** null until a time is sent. */
  tables: (BookableTable & { state: TableAnswer })[] | null
}

export type BookingStatus =
  | 'held'
  | 'pending_payment'
  | 'payment_failed'
  | 'confirmed'
  | 'seated'
  | 'completed'
  | 'cancelled'
  | 'no_show'
  | 'expired'
  | 'released'

export interface Booking {
  reference: string
  /** Goes up with every change. We send back the one that the guest has seen. */
  version: number
  status: BookingStatus
  /** The slug. */
  restaurant: string
  table: string
  table_number: number
  party_size: number
  starts_at: string
  ends_at: string
  deposit: string
  currency: string
  /** Earlier changes can have lowered it. */
  max_refund_percent: number
  /** Money that comes back after a cancellation. */
  refund_due: string | null
  cancel_reason: string
  hold_expires_at: string | null
  hold_extended: boolean
  contact_name: string
  contact_email: string
  contact_phone: string
  notes: string
}

/** The token is sent only once. It proves that the hold is ours. */
export type NewHold = Booking & { hold_token: string }

export interface HoldInput {
  /** A table id, or "any" for the smallest free table that fits. */
  table: string
  date: string
  time: string
  party_size: number
  /** The token of our earlier hold, which the new one replaces. */
  hold_token?: string
}

export interface ContactInput {
  contact_name: string
  contact_email: string
  contact_phone: string
  notes: string
}

export type ProviderName = 'esewa' | 'stripe'

export interface PaymentOptions {
  amount: string
  currency: string
  pay_before: string
  providers: ProviderName[]
}

/** The provider's page. With POST, the fields go there in a form. */
export interface PaymentPage {
  reference: string
  provider: ProviderName
  method: 'GET' | 'POST'
  url: string
  fields: Record<string, string> | null
}

export interface PaymentResult {
  status: 'created' | 'pending' | 'paid' | 'failed' | 'needs_review'
  provider: ProviderName
  amount: string
  currency: string
  booking_status: BookingStatus
  /** Paid too late: the guest gets an email to choose another table. */
  choose_table: boolean
  refunded: boolean
}

/** How somebody opens a booking: with their account, or with the link from an email. */
export type Door = { by: 'account'; reference: string } | { by: 'link'; token: string }

/** The place that the guest wants. */
export interface WantedPlace {
  /** A table id, or "any" for the smallest free table that fits. */
  table: string
  date: string
  time: string
  party_size: number
}

/** What both previews of a change tell about the refund. */
export interface ChangeTerms {
  version: number
  /** After this change, a cancellation pays at most this part of the deposit. */
  max_refund_percent: number
  refund_message: string
}

export interface ChangePreview extends ChangeTerms {
  table: BookableTable
  party_size: number
  starts_at: string
  ends_at: string
  deposit: string
}

export interface CancelTerms {
  version: number
  /** What the server knows as paid. "0" without a payment. */
  deposit_paid: string
  refund_percent: number
  refund_amount: string
  max_refund_percent: number
}

/** The guest paid too late and may choose another table or the money. */
export interface TableOffer {
  status: 'open' | 'accepted' | 'declined' | 'expired'
  expires_at: string
  restaurant: string
  starts_at: string
  ends_at: string
  party_size: number
  deposit: string
  currency: string
  booking_status: BookingStatus
  tables: BookableTable[]
}

const doorUrl = (door: Door) =>
  door.by === 'account'
    ? `/my/bookings/${encodeURIComponent(door.reference)}`
    : `/booking-links/${encodeURIComponent(door.token)}`

/** The link works without a login, so it never sends one. */
const hasLogin = (door: Door) => door.by === 'account'

const offerPath = (token: string) => `/payment-offers/${encodeURIComponent(token)}`

export const bookingsApi = {
  availability(
    slug: string,
    visit: { date: string; partySize: number; time?: string },
    signal?: AbortSignal,
  ) {
    const query = new URLSearchParams({
      date: visit.date,
      party_size: String(visit.partySize),
    })
    if (visit.time) query.set('time', visit.time)
    return request<Availability>(`/restaurants/${slug}/availability/?${query}`, { signal })
  },

  /** Works with and without a login. A login that has ended must not block it. */
  async hold(slug: string, input: HoldInput): Promise<NewHold> {
    const send = (auth: boolean) =>
      request<NewHold>(`/restaurants/${slug}/holds/`, { method: 'POST', body: input, auth })
    try {
      return await send(true)
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return send(false)
      throw error
    }
  },

  extend: (reference: string, hold_token: string) =>
    request<Booking>(`/bookings/${reference}/extend/`, { method: 'POST', body: { hold_token } }),

  release: (reference: string, hold_token: string) =>
    request<null>(`/bookings/${reference}/release/`, { method: 'POST', body: { hold_token } }),

  /** Sending it again returns the same booking. */
  checkout: (reference: string, hold_token: string, contact: ContactInput) =>
    request<Booking>(`/bookings/${reference}/checkout/`, {
      method: 'POST',
      body: { hold_token, ...contact },
      auth: true,
    }),

  /** The latest visit first, 20 on a page. */
  mine: (signal?: AbortSignal, page = 1) =>
    request<Page<Booking>>(`/my/bookings/?page=${page}`, { auth: true, signal }),

  get: (door: Door, signal?: AbortSignal) =>
    request<Booking>(`${doorUrl(door)}/`, { auth: hasLogin(door), signal }),

  /** Saves nothing and keeps no table. */
  previewChange: (door: Door, wanted: WantedPlace, signal?: AbortSignal) =>
    request<ChangePreview>(`${doorUrl(door)}/change-preview/`, {
      method: 'POST',
      body: wanted,
      auth: hasLogin(door),
      signal,
    }),

  /** The terms are the ones that the guest has seen. */
  change: (door: Door, wanted: WantedPlace, { version, max_refund_percent }: ChangeTerms) =>
    request<Booking>(`${doorUrl(door)}/change/`, {
      method: 'POST',
      body: { ...wanted, version, max_refund_percent },
      auth: hasLogin(door),
    }),

  previewCancel: (door: Door, signal?: AbortSignal) =>
    request<CancelTerms>(`${doorUrl(door)}/cancel-preview/`, { auth: hasLogin(door), signal }),

  cancel: (door: Door, { version, refund_amount }: CancelTerms) =>
    request<Booking>(`${doorUrl(door)}/cancel/`, {
      method: 'POST',
      body: { version, refund_amount },
      auth: hasLogin(door),
    }),

  offer: (token: string, signal?: AbortSignal) =>
    request<TableOffer>(`${offerPath(token)}/`, { signal }),

  acceptOffer: (token: string, table: string) =>
    request<TableOffer>(`${offerPath(token)}/accept/`, { method: 'POST', body: { table } }),

  declineOffer: (token: string) =>
    request<TableOffer>(`${offerPath(token)}/decline/`, { method: 'POST' }),

  paymentOptions: (reference: string, signal?: AbortSignal) =>
    request<PaymentOptions>(`/my/bookings/${reference}/payment-options/`, { auth: true, signal }),

  /** The same page again, unless the guest wants a new attempt. */
  startPayment: (reference: string, provider: ProviderName, new_attempt = false) =>
    request<PaymentPage>(`/my/bookings/${reference}/payments/`, {
      method: 'POST',
      body: { provider, new_attempt },
      auth: true,
    }),

  /** Makes the server ask the provider. `data` comes from eSewa's address. */
  checkPayment: (payment: string, data: string, signal?: AbortSignal) =>
    request<PaymentResult>(`/payments/${encodeURIComponent(payment)}/return/`, {
      method: 'POST',
      body: data ? { data } : {},
      signal,
    }),
}
