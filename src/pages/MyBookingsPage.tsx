import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { bookingsApi, type Booking } from '../api/bookings'
import { restaurantsApi } from '../api/restaurants'
import { useAuth } from '../auth/authContext'
import { AccountPanel } from '../booking/AccountPanel'
import { isComing, STATUS_NAMES } from '../booking/manage'
import { TryAgain } from '../booking/TryAgain'
import { useLoad } from '../booking/useLoad'
import { bookingPath, clockName, dateOf, formatLongDate, formatRange } from '../booking/visit'
import { Button, ButtonLink } from '../components/Button'
import { Chip } from '../components/Chip'
import { PageShell } from '../components/PageShell'
import { PixelSticker } from '../components/PixelSticker'
import type { Restaurant } from '../api/types'
import { formatGuests } from '../search/search'
import './forms.css'
import './MyBookingsPage.css'

const DAY_MS = 24 * 60 * 60_000

interface Loaded {
  user: number
  bookings: Booking[]
  /** How many pages these are. It can be more than we asked for. */
  pages: number
  hasMore: boolean
}

/**
 * The API sends the latest visit first. So load at least until the visits are
 * over: otherwise the next visit could be missing.
 */
async function loadBookings(user: number, pages: number, signal: AbortSignal): Promise<Loaded> {
  const found = new Map<string, Booking>()
  for (let page = 1; ; page++) {
    const { results, next } = await bookingsApi.mine(signal, page)
    for (const booking of results) found.set(booking.reference, booking)
    const last = results.at(-1)
    const isAllComing = last !== undefined && Date.parse(last.starts_at) > Date.now() - DAY_MS
    if (!next || (page >= pages && !isAllComing)) {
      return { user, bookings: [...found.values()], pages: page, hasMore: next !== null }
    }
  }
}

/** A booking only has the restaurant's short name. Without an answer we show that. */
function useRestaurants(slugs: string[]) {
  const key = [...new Set(slugs)].sort().join(' ')
  const { data } = useLoad(key || null, async (signal) => {
    const answers = await Promise.allSettled(
      key.split(' ').map((slug) => restaurantsApi.get(slug, signal)),
    )
    return answers.flatMap((answer) => (answer.status === 'fulfilled' ? answer.value : []))
  })
  return new Map(data?.map((restaurant) => [restaurant.slug, restaurant]))
}

function BookingCard({ booking, restaurant, isPast }: {
  booking: Booking
  restaurant: Restaurant | undefined
  isPast?: boolean
}) {
  return (
    <li className={`my-booking ${isPast ? 'my-booking-past' : ''}`}>
      <div>
        <h3>
          <Link to={bookingPath(booking.reference)}>
            {restaurant?.name ?? booking.restaurant.replaceAll('-', ' ')}
            <span className="visually-hidden">, booking {booking.reference}</span>
          </Link>
        </h3>
        <p>
          {formatLongDate(dateOf(booking.starts_at))},{' '}
          {formatRange(booking.starts_at, booking.ends_at)}
          {restaurant && <span className="muted"> ({clockName(restaurant.timezone)})</span>}
        </p>
        <p>
          Table {booking.table_number}, {formatGuests(booking.party_size)}
        </p>
      </div>
      <Chip tone={booking.status === 'confirmed' ? 'sage' : undefined}>
        {STATUS_NAMES[booking.status]}
      </Chip>
    </li>
  )
}

function Bookings({ userId }: { userId: number }) {
  const [pages, setPages] = useState(1)
  const { data, error, reload } = useLoad(`${userId} ${pages}`, (signal) =>
    loadBookings(userId, pages, signal),
  )
  // Keep showing the list while it is loaded again.
  const [last, setLast] = useState<Loaded | null>(null)
  if (data && data !== last) setLast(data)
  const shown = data ?? (last?.user === userId ? last : null)
  const restaurants = useRestaurants(shown?.bookings.map(({ restaurant }) => restaurant) ?? [])

  // A booking may have changed in another tab, or at the restaurant.
  useEffect(() => {
    const check = () => {
      if (document.visibilityState === 'visible') reload()
    }
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [reload])

  const problem = error && <TryAgain error={error} onRetry={reload} />
  if (!shown) return problem ?? <p role="status">Loading your bookings…</p>

  const { bookings, hasMore } = shown
  const isLoading = !data && !error
  const coming = bookings
    .filter(isComing)
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))
  const past = bookings.filter((booking) => !isComing(booking))
  if (bookings.length === 0) {
    return (
      <>
        {problem}
        <div className="message">
          <PixelSticker name="cup" size={64} />
          <p role="status">You have no bookings yet. Shall we find you a table?</p>
          <ButtonLink to="/restaurants">Find a restaurant</ButtonLink>
        </div>
      </>
    )
  }

  return (
    <>
      {problem}
      <section aria-labelledby="coming">
        <h2 id="coming">Coming</h2>
        {coming.length > 0 ? (
          <ul className="my-bookings-list">
            {coming.map((booking) => (
              <BookingCard
                key={booking.reference}
                booking={booking}
                restaurant={restaurants.get(booking.restaurant)}
              />
            ))}
          </ul>
        ) : (
          <>
            <p>You have no coming visits.</p>
            <p>
              <ButtonLink to="/restaurants">Find a restaurant</ButtonLink>
            </p>
          </>
        )}
      </section>
      {(past.length > 0 || hasMore) && (
        <section aria-labelledby="past">
          <h2 id="past">Past and cancelled</h2>
          <ul className="my-bookings-list">
            {past.map((booking) => (
              <BookingCard
                key={booking.reference}
                booking={booking}
                restaurant={restaurants.get(booking.restaurant)}
                isPast
              />
            ))}
          </ul>
          {hasMore && (
            <Button
              variant="light"
              busy={isLoading}
              onClick={() => !isLoading && setPages(shown.pages + 1)}
            >
              {isLoading ? 'Loading…' : 'Show older bookings'}
            </Button>
          )}
        </section>
      )}
    </>
  )
}

/** The guest's coming and past bookings. */
export function MyBookingsPage() {
  const { user } = useAuth()
  if (!user) {
    return (
      <PageShell title="My bookings">
        <AccountPanel title="My bookings" text="Sign in to see your bookings." />
      </PageShell>
    )
  }
  return (
    <PageShell title="My bookings" width="wide">
      <div className="my-bookings">
        <h1>My bookings</h1>
        <Bookings key={user.id} userId={user.id} />
      </div>
    </PageShell>
  )
}
