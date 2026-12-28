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

  mine: (signal?: AbortSignal) => request<Page<Booking>>('/my/bookings/', { auth: true, signal }),

  get: (reference: string, signal?: AbortSignal) =>
    request<Booking>(`/my/bookings/${encodeURIComponent(reference)}/`, { auth: true, signal }),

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
