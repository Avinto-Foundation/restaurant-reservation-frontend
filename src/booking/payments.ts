import type { PaymentPage, ProviderName } from '../api/bookings'
import { bookingsApi } from '../api/bookings'

export const PROVIDERS: Record<ProviderName, { name: string; text: string }> = {
  esewa: { name: 'eSewa', text: 'Pay in rupees' },
  stripe: { name: 'Card with Stripe', text: 'Visa or Mastercard' },
}

// The return page only gets the payment's reference. We remember its booking
// in this tab. The booking itself is always asked from the server.
const STARTED = 'sweetable.payments'

type Started = Record<string, { booking: string; provider: ProviderName }>

function readStarted(): Started {
  try {
    return JSON.parse(sessionStorage.getItem(STARTED) ?? '{}') as Started
  } catch {
    return {}
  }
}

/** The booking of a payment that was started in this tab. */
export const bookingOfPayment = (payment: string): string | null =>
  readStarted()[payment]?.booking ?? null

/** The way to pay that was already started for a booking. */
export const startedProvider = (booking: string): ProviderName | null =>
  Object.values(readStarted()).findLast((one) => one.booking === booking)?.provider ?? null

/** Leave Sweetable and open the provider's own page. */
function openPage({ method, url, fields }: PaymentPage) {
  // Never open anything else than a real, encrypted page.
  if (new URL(url).protocol !== 'https:') throw new Error('Not a payment page')
  if (method === 'GET') {
    window.location.assign(url)
    return
  }
  const form = document.createElement('form')
  form.method = 'POST'
  form.action = url
  form.hidden = true
  for (const [name, value] of Object.entries(fields ?? {})) {
    const input = document.createElement('input')
    input.type = 'hidden'
    input.name = name
    input.value = value
    form.append(input)
  }
  document.body.append(form)
  form.submit()
  form.remove()
}

export async function goToPayment(booking: string, provider: ProviderName, newAttempt = false) {
  const page = await bookingsApi.startPayment(booking, provider, newAttempt)
  const started = readStarted()
  delete started[page.reference] // The newest one goes to the end.
  started[page.reference] = { booking, provider }
  sessionStorage.setItem(STARTED, JSON.stringify(started))
  openPage(page)
}
