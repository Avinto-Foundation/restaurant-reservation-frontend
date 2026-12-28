import { useRef } from 'react'
import { ButtonLink } from '../components/Button'
import { RestaurantList } from '../components/RestaurantList'
import { formatDate, formatGuests, formatTime, type Search } from '../search/search'
import { useSearch } from '../search/searchContext'
import { useRestaurants } from '../search/useRestaurants'
import { useShowResults } from '../search/useShowResults'
import './RestaurantsPage.css'

/** For example: “momo” in Lalitpur, Fri 1 Jan around 7:30 PM, 2 guests */
function describe({ city, text, slot }: Search): string {
  const what = [text && `“${text}”`, city && `in ${city}`].filter(Boolean).join(' ')
  const when =
    slot &&
    `${formatDate(slot.date)} around ${formatTime(slot.time)}, ${formatGuests(slot.partySize)}`
  return [what, when].filter(Boolean).join(', ')
}

/** Every restaurant that fits the choices in the header. */
export function RestaurantsPage() {
  const { search } = useSearch()
  const results = useRestaurants(search)
  const titleRef = useRef<HTMLHeadingElement>(null)
  useShowResults(titleRef)
  const description = describe(search)

  return (
    <div className="results-page">
      <title>Restaurants | Sweetable</title>
      <div className="results-title">
        <div>
          <h1 ref={titleRef} tabIndex={-1}>
            Restaurants
          </h1>
          <p className="muted">{description || 'Every restaurant on Sweetable'}</p>
        </div>
        {description && (
          <ButtonLink to="/restaurants" state={{ showResults: true }} variant="light">
            Clear search
          </ButtonLink>
        )}
      </div>
      <RestaurantList results={results} titleRef={titleRef} />
    </div>
  )
}
