import { Link } from 'react-router'
import type { FoundRestaurant } from '../api/types'
import { ShopCanvas } from '../room/ShopCanvas'
import { formatTime } from '../search/search'
import { Chip } from './Chip'
import { formatPlace } from './formatPlace'
import './RestaurantCard.css'

const BACKGROUNDS = ['var(--blush)', 'var(--cream)', 'var(--mist)']

interface Props {
  restaurant: Pick<
    FoundRestaurant,
    'name' | 'city' | 'address' | 'cuisine' | 'logo' | 'primary_color' | 'secondary_color'
  > &
    Partial<Pick<FoundRestaurant, 'available_times' | 'requested_time_available'>>
  /** The time the visitor asked for, such as 19:30. */
  askedTime?: string
  /** Address of the restaurant's page, for the whole card or one of its times. */
  linkTo?: (time?: string) => string
  /** Position in the list. It picks the background colour. */
  index?: number
}

export function RestaurantCard({ restaurant, askedTime, linkTo, index = 0 }: Props) {
  const { name, city, address, cuisine, logo } = restaurant
  const place = formatPlace(address, city)
  // The API sends the nearest time first. People read times by the clock.
  const times = [...(restaurant.available_times ?? [])].sort(
    (a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at),
  )
  return (
    <article className="restaurant-card">
      <div
        className="restaurant-shop"
        style={{ background: BACKGROUNDS[index % BACKGROUNDS.length] }}
      >
        <ShopCanvas
          wallColor={restaurant.primary_color}
          awningColor={restaurant.secondary_color}
        />
      </div>
      <div className="restaurant-name">
        {logo && <img src={logo} alt="" width="60" height="60" />}
        <h3>{linkTo ? <Link to={linkTo()}>{name}</Link> : name}</h3>
      </div>
      {place && <p className="muted">{place}</p>}
      {cuisine && <p className="muted">{cuisine}</p>}
      {askedTime && restaurant.requested_time_available === false && (
        <p className="restaurant-not-free">{formatTime(askedTime)} is not available</p>
      )}
      {times.length > 0 && (
        <ul className="restaurant-times" aria-label="Free times">
          {times.map(({ time, starts_at }) => (
            <li key={starts_at}>
              {linkTo ? (
                <Link to={linkTo(time)} aria-label={`${name} at ${formatTime(time)}`}>
                  <Chip tone="on">{formatTime(time)}</Chip>
                </Link>
              ) : (
                <Chip tone="on">{formatTime(time)}</Chip>
              )}
            </li>
          ))}
        </ul>
      )}
    </article>
  )
}
