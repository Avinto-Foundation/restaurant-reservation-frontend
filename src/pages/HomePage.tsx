import { useRef } from 'react'
import { ButtonLink } from '../components/Button'
import { Card } from '../components/Card'
import { Gingham } from '../components/Gingham'
import { PixelSticker } from '../components/PixelSticker'
import { RestaurantList } from '../components/RestaurantList'
import { Scallop } from '../components/Scallop'
import { RoomCanvas } from '../room/RoomCanvas'
import { sampleFloor, sampleTableStates } from '../room/sampleFloor'
import { formatDate, formatGuests, formatTime, resultsPath } from '../search/search'
import { useSearch } from '../search/searchContext'
import { useRestaurants } from '../search/useRestaurants'
import { useShowResults } from '../search/useShowResults'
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

/** The design shows one row of three. "See all" has the rest. */
const NEARBY = 3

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

export function HomePage() {
  const { search, isSuggestion } = useSearch()
  const { slot } = search
  // Our own suggestion must never lead to an empty page.
  const results = useRestaurants(search, { orPlainList: isSuggestion })
  const titleRef = useRef<HTMLHeadingElement>(null)
  useShowResults(titleRef, { scroll: true })

  // Without free tables at the suggested time, the full list must not ask for it.
  const allResults = resultsPath(results.isPlainList ? { ...search, slot: null } : search)

  return (
    <div>
      <title>Sweetable | Pick your exact table</title>
      <section className="home-hero">
        <div className="home-hero-text">
          <h1>Good food, better company.</h1>
          <p>Discover restaurants, pick your spot and book it in just a few clicks.</p>
          <ButtonLink to={allResults} size="large">
            Book a table
          </ButtonLink>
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
        <div className="home-section-title">
          <h2 ref={titleRef} tabIndex={-1}>
            Nearby restaurants
          </h2>
          <ButtonLink to={allResults} variant="light" aria-label="See all restaurants">
            See all
          </ButtonLink>
        </div>
        {results.isPlainList && results.count > 0 && slot && (
          <p className="home-note">
            No tables are free for {formatGuests(slot.partySize)} on {formatDate(slot.date)} around{' '}
            {formatTime(slot.time)}. Here are our restaurants. Pick another time to see free
            tables.
          </p>
        )}
        <RestaurantList results={results} limit={NEARBY} titleRef={titleRef} />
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
