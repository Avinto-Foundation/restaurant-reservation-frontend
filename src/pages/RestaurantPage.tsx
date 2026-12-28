import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { bookingsApi } from '../api/bookings'
import { restaurantsApi } from '../api/restaurants'
import type { Restaurant } from '../api/types'
import { isTemporary } from '../booking/problems'
import { TryAgain } from '../booking/TryAgain'
import { UnfinishedBooking } from '../booking/UnfinishedBooking'
import { useLoad } from '../booking/useLoad'
import {
  clockName,
  formatLongDate,
  readVisit,
  restaurantPath,
  tablesPath,
  type Visit,
} from '../booking/visit'
import { Button, ButtonLink } from '../components/Button'
import { Card } from '../components/Card'
import { Field } from '../components/Field'
import { formatPlace } from '../components/formatPlace'
import { MessagePage } from '../components/MessagePage'
import { ShopCanvas } from '../room/ShopCanvas'
import {
  addDays,
  formatGuests,
  formatTime,
  isBookableDate,
  MAX_DAYS_AHEAD,
  MAX_GUESTS,
  today,
} from '../search/search'
import './RestaurantPage.css'

const GUESTS = Array.from({ length: MAX_GUESTS }, (_, i) => i + 1)

/** The start times of one day. Full ones are shown, but cannot be chosen. */
function StartTimes({ restaurant, visit }: { restaurant: Restaurant; visit: Visit }) {
  const { slug, timezone } = restaurant
  const { date, partySize } = visit
  const { data, error, reload } = useLoad(`${slug} ${date} ${partySize}`, (signal) =>
    bookingsApi.availability(slug, { date, partySize }, signal),
  )

  if (error?.status === 404) {
    return <p>This restaurant does not take online bookings yet. Please come back soon.</p>
  }
  if (error && isTemporary(error)) return <TryAgain error={error} onRetry={reload} />
  if (error) return <p role="alert">{error.message}</p>
  if (!data) return <p role="status">Looking for free times…</p>

  const { slots } = data
  const free = slots.filter((slot) => slot.available)
  const chosen = free.find((slot) => slot.time === visit.time)
  const nextDay = addDays(date, 1)

  return (
    <>
      <p role="status" className={free.length ? 'visually-hidden' : undefined}>
        {free.length
          ? `${free.length} free start times`
          : slots.length
            ? `Every time on ${formatLongDate(date)} is full for ${formatGuests(partySize)}.`
            : `There are no times to book on ${formatLongDate(date)}.`}
      </p>
      {visit.time && !chosen && free.length > 0 && (
        <p>
          <strong>{formatTime(visit.time)} is not available.</strong> Please choose another time.
        </p>
      )}
      {slots.length > 0 && (
        <ul className="start-times" aria-label="Start times">
          {slots.map(({ time, available }) => (
            <li key={time}>
              {available ? (
                <Link
                  to={tablesPath(slug, { ...visit, time })}
                  className={time === chosen?.time ? 'start-time start-time-chosen' : 'start-time'}
                >
                  {formatTime(time)}
                </Link>
              ) : (
                <span className="start-time start-time-full">
                  <s>{formatTime(time)}</s> Full
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="small muted">Times are on the restaurant’s clock ({clockName(timezone)}).</p>
      {chosen && (
        <ButtonLink to={tablesPath(slug, { ...visit, time: chosen.time })} size="large">
          Choose a table for {formatTime(chosen.time)}
        </ButtonLink>
      )}
      {free.length === 0 && isBookableDate(nextDay, timezone) && (
        <ButtonLink
          to={restaurantPath(slug, { ...visit, date: nextDay })}
          replace
          preventScrollReset
          variant="light"
        >
          Try the next day
        </ButtonLink>
      )}
    </>
  )
}

function DateField({ visit, timezone, onChange }: {
  visit: Visit
  timezone: string
  onChange: (date: string) => void
}) {
  // While somebody types, the date can be incomplete. Only a good one counts.
  const [draft, setDraft] = useState(visit.date)
  const [shown, setShown] = useState(visit.date)
  if (shown !== visit.date) {
    setShown(visit.date)
    setDraft(visit.date)
  }
  const first = today(timezone)
  return (
    <Field
      label="Date"
      type="date"
      min={first}
      max={addDays(first, MAX_DAYS_AHEAD)}
      value={draft}
      onChange={(e) => {
        setDraft(e.target.value)
        if (isBookableDate(e.target.value, timezone)) onChange(e.target.value)
      }}
      onBlur={() => setDraft(visit.date)}
    />
  )
}

export function RestaurantPage() {
  const { slug = '' } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { data: restaurant, error, reload } = useLoad(slug, (signal) =>
    restaurantsApi.get(slug, signal),
  )

  if (error) {
    return error.status === 404 ? (
      <MessagePage
        title="We do not know this restaurant"
        text="It may have closed its page, or the address is wrong."
        sticker="small"
      >
        <ButtonLink to="/restaurants">See all restaurants</ButtonLink>
      </MessagePage>
    ) : (
      <MessagePage title="We could not load this restaurant" text={error.message} sticker="booked">
        <Button onClick={reload}>Try again</Button>
      </MessagePage>
    )
  }
  if (!restaurant) {
    return <MessagePage title="One moment" text="Loading the restaurant." sticker="cup" />
  }

  const visit = readVisit(params, restaurant.timezone)
  const change = (next: Partial<Visit>) =>
    navigate(restaurantPath(slug, { ...visit, ...next }), {
      replace: true,
      preventScrollReset: true,
    })
  const place = formatPlace(restaurant.address, restaurant.city)

  return (
    <div className="restaurant-page">
      <title>{`${restaurant.name} | Sweetable`}</title>
      <UnfinishedBooking />
      <div className="restaurant-columns">
        <section className="restaurant-details">
          <div className="restaurant-front">
            <ShopCanvas
              wallColor={restaurant.primary_color}
              awningColor={restaurant.secondary_color}
            />
          </div>
          <div className="restaurant-title">
            {restaurant.logo && <img src={restaurant.logo} alt="" width="72" height="72" />}
            <h1>{restaurant.name}</h1>
          </div>
          {place && <p>{place}</p>}
          {restaurant.cuisine && <p className="muted">{restaurant.cuisine}</p>}
          {restaurant.description && (
            <p className="restaurant-text">{restaurant.description}</p>
          )}
          {restaurant.images.length > 0 && (
            <ul className="restaurant-pictures">
              {restaurant.images.map((picture, i) => (
                <li key={picture.id}>
                  <img src={picture.image} alt={`${restaurant.name}, picture ${i + 1}`} />
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="restaurant-booking" aria-labelledby="book-title">
          <Card>
            <h2 id="book-title">Book a table</h2>
            <div className="restaurant-choices">
              <DateField
                visit={visit}
                timezone={restaurant.timezone}
                onChange={(date) => change({ date })}
              />
              <div className="field">
                <label htmlFor="guests">Guests</label>
                <select
                  id="guests"
                  className="field-control"
                  value={visit.partySize}
                  onChange={(e) => change({ partySize: Number(e.target.value) })}
                >
                  {GUESTS.map((count) => (
                    <option key={count} value={count}>
                      {formatGuests(count)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <h3>{formatLongDate(visit.date)}</h3>
            <StartTimes restaurant={restaurant} visit={visit} />
          </Card>
        </section>
      </div>
    </div>
  )
}
