import { useState, type RefObject } from 'react'
import { restaurantPath } from '../booking/visit'
import { resultsPath } from '../search/search'
import { useSearch } from '../search/searchContext'
import type { RestaurantResults } from '../search/useRestaurants'
import { Button, ButtonLink } from './Button'
import { Card } from './Card'
import { PixelSticker } from './PixelSticker'
import { RestaurantCard } from './RestaurantCard'
import './RestaurantList.css'

interface Props {
  results: RestaurantResults
  /** Show only the first few, without "Show more". */
  limit?: number
  /** Gets the focus when the button that had it goes away. */
  titleRef: RefObject<HTMLElement | null>
}

const focus = (element: HTMLElement | null) => element?.focus({ preventScroll: true })

/** The cards of a search, or a message when there are none. */
export function RestaurantList({ results, limit, titleRef }: Props) {
  const { search } = useSearch()
  const { restaurants, count, error, isLoading, isLoadingMore, hasMore } = results
  const shown = limit ? restaurants.slice(0, limit) : restaurants
  // After "Show more", the keyboard goes on from the first new card.
  const [firstNew, setFirstNew] = useState<number | null>(null)

  const isFiltered = Boolean(search.city || search.text || search.slot)
  const isEmpty = !isLoading && !error && shown.length === 0
  const askedTime = results.isPlainList ? undefined : search.slot?.time

  function retry() {
    if (restaurants.length > 0) {
      results.loadMore()
      return
    }
    focus(titleRef.current)
    results.retry()
  }

  let status = `${shown.length} of ${count} restaurants shown`
  if (isLoading || isLoadingMore) status = 'Loading restaurants…'
  else if (error || isEmpty) status = ''

  return (
    <>
      <p role="status" className="visually-hidden">
        {status}
      </p>

      {isLoading && (
        <div className="restaurant-grid" aria-hidden="true">
          {[1, 2, 3].map((n) => (
            <div key={n} className="restaurant-waiting">
              <div />
            </div>
          ))}
        </div>
      )}

      {shown.length > 0 && (
        <ul className="restaurant-grid">
          {shown.map((restaurant, i) => (
            <li
              key={restaurant.slug}
              tabIndex={i === firstNew ? -1 : undefined}
              ref={i === firstNew ? focus : undefined}
            >
              <RestaurantCard
                restaurant={restaurant}
                askedTime={askedTime}
                linkTo={(time) =>
                  restaurantPath(
                    restaurant.slug,
                    search.slot ? { ...search.slot, time: time ?? search.slot.time } : undefined,
                  )
                }
                index={i}
              />
            </li>
          ))}
        </ul>
      )}

      {isEmpty && (
        <Card>
          <div className="list-message" role="status">
            <PixelSticker name="cup" size={72} />
            {isFiltered && !results.isPlainList ? (
              <>
                <h3>{search.slot ? 'No free tables found' : 'No restaurants found'}</h3>
                <p>
                  {search.slot
                    ? 'Try another day, fewer guests or a shorter search.'
                    : 'Try another city or a shorter search.'}
                </p>
                <div className="list-buttons">
                  {search.slot && (search.city || search.text) && (
                    <ButtonLink to={resultsPath({ ...search, slot: null })}>
                      Search at any time
                    </ButtonLink>
                  )}
                  <ButtonLink to="/restaurants" state={{ showResults: true }} variant="light">
                    Clear search
                  </ButtonLink>
                </div>
              </>
            ) : (
              <>
                <h3>The tables are still being set</h3>
                <p>No restaurants are open here yet. Come back soon, or add your own.</p>
                <ButtonLink to="/register?role=manager">Add my restaurant</ButtonLink>
              </>
            )}
          </div>
        </Card>
      )}

      {error && (
        <Card>
          <div className="list-message" role="alert">
            <PixelSticker name="booked" size={56} />
            <h3>We could not load the restaurants</h3>
            <p>{error}</p>
            <Button onClick={retry}>Try again</Button>
          </div>
        </Card>
      )}

      {!limit && !error && hasMore && (
        <div className="list-more">
          <Button
            variant="light"
            busy={isLoadingMore}
            onClick={() => {
              setFirstNew(restaurants.length)
              results.loadMore()
            }}
          >
            {isLoadingMore ? 'Loading…' : 'Show more'}
          </Button>
        </div>
      )}
    </>
  )
}
