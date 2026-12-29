import { useNavigate, useParams, useSearchParams } from 'react-router'
import { restaurantsApi } from '../api/restaurants'
import { StartTimes } from '../booking/StartTimes'
import { UnfinishedBooking } from '../booking/UnfinishedBooking'
import { useLoad } from '../booking/useLoad'
import {
  formatLongDate,
  readVisit,
  restaurantPath,
  tablesPath,
  type Visit,
} from '../booking/visit'
import { VisitFields } from '../booking/VisitFields'
import { Button, ButtonLink } from '../components/Button'
import { Card } from '../components/Card'
import { formatPlace } from '../components/formatPlace'
import { MessagePage } from '../components/MessagePage'
import { ShopCanvas } from '../room/ShopCanvas'
import './RestaurantPage.css'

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
            <VisitFields visit={visit} timezone={restaurant.timezone} onChange={change} />
            <h3>{formatLongDate(visit.date)}</h3>
            <StartTimes
              restaurant={restaurant}
              visit={visit}
              pathFor={(next) => tablesPath(slug, next)}
              dayPath={(date) => restaurantPath(slug, { ...visit, date })}
            />
          </Card>
        </section>
      </div>
    </div>
  )
}
