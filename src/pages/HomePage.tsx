import { useEffect, useState } from 'react'
import { toApiError } from '../api/errors'
import { restaurantsApi } from '../api/restaurants'
import type { Page, Restaurant } from '../api/types'
import { Button, ButtonLink } from '../components/Button'
import { Card } from '../components/Card'
import { Gingham } from '../components/Gingham'
import { PixelSticker } from '../components/PixelSticker'
import { RestaurantCard } from '../components/RestaurantCard'
import { Scallop } from '../components/Scallop'
import { RoomCanvas } from '../room/RoomCanvas'
import { sampleFloor, sampleTableStates } from '../room/sampleFloor'
import './HomePage.css'

const HERO_MARKERS = [
  {
    id: 'pick',
    at: [10.6, 4.7, 1.9] as const, // Above table 5.
    content: (
      <span className="sit-here">
        <PixelSticker name="star" size={20} />
        Sit here
      </span>
    ),
  },
]

const STEPS = [
  { sticker: 'cup', title: 'Check out restaurants', text: 'See who has tables free at your time.' },
  {
    sticker: 'star',
    title: 'Pick your exact table',
    text: 'Step inside the room and try the view from each seat.',
  },
  {
    sticker: 'free',
    title: 'Get your confirmation',
    text: 'It lands in your email. Now be on your way!',
  },
] as const

function RestaurantList() {
  const [restaurants, setRestaurants] = useState<Restaurant[]>([])
  const [nextPage, setNextPage] = useState<number | null>(1)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(true)

  function showPage(page: number, answer: Page<Restaurant>) {
    // Page 1 replaces the list; later pages are added to the end.
    setRestaurants((old) => (page === 1 ? answer.results : [...old, ...answer.results]))
    setNextPage(answer.next ? page + 1 : null)
    setBusy(false)
  }

  function showError(caught: unknown) {
    setError(toApiError(caught).message)
    setBusy(false)
  }

  useEffect(() => {
    const controller = new AbortController()
    restaurantsApi
      .list(1, controller.signal)
      .then((answer) => showPage(1, answer))
      .catch((caught: unknown) => {
        if (!controller.signal.aborted) showError(caught)
      })
    return () => controller.abort()
  }, [])

  function loadMore() {
    if (busy || nextPage === null) return
    setBusy(true)
    setError('')
    restaurantsApi
      .list(nextPage)
      .then((answer) => showPage(nextPage, answer))
      .catch(showError)
  }

  const isEmpty = !busy && !error && restaurants.length === 0

  return (
    <>
      <p role="status" className={busy && !restaurants.length ? undefined : 'visually-hidden'}>
        {busy ? 'Loading restaurants…' : error ? '' : `${restaurants.length} restaurants shown`}
      </p>

      {restaurants.length > 0 && (
        <ul className="restaurant-grid">
          {restaurants.map((restaurant, i) => (
            <li key={restaurant.slug}>
              <RestaurantCard restaurant={restaurant} index={i} />
            </li>
          ))}
        </ul>
      )}

      {isEmpty && (
        <Card>
          <div className="home-message">
            <PixelSticker name="cup" size={72} />
            <h3>The tables are still being set</h3>
            <p>No restaurants are open here yet. Come back soon, or add your own.</p>
            <ButtonLink to="/register?role=manager">Add my restaurant</ButtonLink>
          </div>
        </Card>
      )}

      {error && (
        <Card>
          <div className="home-message" role="alert">
            <PixelSticker name="booked" size={56} />
            <h3>We could not load the restaurants</h3>
            <p>{error}</p>
            <Button onClick={loadMore}>Try again</Button>
          </div>
        </Card>
      )}

      {!error && restaurants.length > 0 && nextPage !== null && (
        <div className="home-more">
          <Button variant="light" busy={busy} onClick={loadMore}>
            {busy ? 'Loading…' : 'Show more'}
          </Button>
        </div>
      )}
    </>
  )
}

export function HomePage() {
  return (
    <div>
      <title>Sweetable | Pick your exact table</title>
      <section className="home-hero">
        <div className="home-hero-text">
          <h1>Good food, better company.</h1>
          <p>Discover restaurants, pick your spot and book it in just a few clicks.</p>
          <a className="button button-solid button-large" href="#restaurants">
            Find a restaurant
          </a>
        </div>
        <div className="home-hero-room">
          <RoomCanvas
            floor={sampleFloor}
            tableStates={sampleTableStates}
            view="hero"
            markers={HERO_MARKERS}
            label="A small 3D restaurant with window seats, a stage and a garden terrace"
          />
        </div>
        <Scallop />
      </section>

      <section id="restaurants" className="home-section">
        <h2>Restaurants to discover</h2>
        <RestaurantList />
      </section>

      <section className="home-steps">
        <div className="home-section">
          <h2>How it works</h2>
          <ol>
            {STEPS.map((step) => (
              <li key={step.title}>
                <PixelSticker name={step.sticker} size={76} />
                <div>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="home-ending">
        <Gingham cell={58} />
        <div className="home-ending-card">
          <Card>
            <h2>Book your table now, and be with your loved ones over good food.</h2>
          </Card>
        </div>
      </section>
    </div>
  )
}
