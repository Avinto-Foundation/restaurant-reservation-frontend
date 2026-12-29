import { useEffect, useMemo } from 'react'
import { Outlet, useParams } from 'react-router'
import type { Door } from '../api/bookings'
import { useAuth } from '../auth/authContext'
import { AccountPanel } from '../booking/AccountPanel'
import { BookingShell } from '../booking/BookingShell'
import { useBooking, type Managed } from '../booking/manage'
import { useLoadPlace } from '../booking/place'
import { isTemporary } from '../booking/problems'
import { TryAgain } from '../booking/TryAgain'
import { ButtonLink } from '../components/Button'
import { Card } from '../components/Card'
import { PixelSticker } from '../components/PixelSticker'
import './BookingPage.css'
import './TablesPage.css'

/**
 * Loads one booking for the pages inside it, from the account or through the
 * secure link. They share it, so every page shows a change at once.
 */
export function ManagedBooking({ by }: { by: Door['by'] }) {
  const { reference = '', token = '' } = useParams()
  const { user } = useAuth()
  const door = useMemo<Door>(
    () => (by === 'link' ? { by, token } : { by, reference }),
    [by, reference, token],
  )
  const { booking, news, error, reload, update } = useBooking(door, user?.id ?? null)
  const place = useLoadPlace(booking?.restaurant ?? null)

  // The booking may have changed in another tab, or at the restaurant.
  const isLoaded = booking !== null
  useEffect(() => {
    if (!isLoaded) return
    const check = () => {
      if (document.visibilityState === 'visible') reload()
    }
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [isLoaded, reload])

  if (by === 'account' && !user) {
    return (
      <BookingShell title="Your booking" look="page">
        <div className="booking-account">
          <Card>
            <AccountPanel title="Your booking" text="Sign in to see your booking." />
          </Card>
        </div>
      </BookingShell>
    )
  }

  const isGone = error !== null && !isTemporary(error)
  if (!booking || isGone) {
    return (
      <BookingShell title={isGone ? 'Booking not found' : 'Your booking'} look="page">
        <div className="tables-message">
          {error && !isGone ? (
            <TryAgain error={error} onRetry={reload} />
          ) : isGone ? (
            <>
              <PixelSticker name="held" size={56} />
              {by === 'link' ? (
                <>
                  <h1>This link does not open a booking</h1>
                  <p role="status">
                    A part of it may be missing, or the visit was more than 30 days ago. Please open
                    the link in your email again, or sign in to see your bookings.
                  </p>
                </>
              ) : (
                <>
                  <h1>We cannot find this booking</h1>
                  <p role="status">
                    It may belong to another account, or the time to pay is over. If you have
                    already paid, you do not need to do anything: we check it and send you an email.
                  </p>
                </>
              )}
              <ButtonLink to="/bookings">My bookings</ButtonLink>
              <ButtonLink to="/restaurants" variant="light">
                See all restaurants
              </ButtonLink>
            </>
          ) : (
            <p role="status">Loading your booking…</p>
          )}
        </div>
      </BookingShell>
    )
  }

  const managed: Managed = {
    door,
    booking,
    news,
    place: place.data,
    placeError: place.error,
    reloadPlace: place.reload,
    error,
    reload,
    update,
  }
  return <Outlet context={managed} />
}
