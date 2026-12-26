import type { Restaurant } from '../api/types'
import { ShopCanvas } from '../room/ShopCanvas'
import { Chip } from './Chip'
import './RestaurantCard.css'

const BACKGROUNDS = ['var(--blush)', 'var(--cream)', 'var(--mist)']

interface Props {
  restaurant: Pick<
    Restaurant,
    'name' | 'description' | 'logo' | 'primary_color' | 'secondary_color'
  > &
    Partial<Pick<Restaurant, 'booking_minutes' | 'default_deposit'>>
  /** Position in the list. It picks the background colour. */
  index?: number
}

function formatMinutes(minutes: number) {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return [hours && `${hours} h`, rest && `${rest} min`].filter(Boolean).join(' ')
}

export function RestaurantCard({ restaurant, index = 0 }: Props) {
  const { name, description, logo, booking_minutes, default_deposit } = restaurant
  const deposit = Number(default_deposit ?? 0)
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
        {logo && <img src={logo} alt="" width="52" height="52" />}
        <h3>{name}</h3>
      </div>
      {description && <p className="restaurant-about muted">{description}</p>}
      {booking_minutes !== undefined && (
        <div className="restaurant-chips">
          <Chip>{formatMinutes(booking_minutes)} per booking</Chip>
          {deposit > 0 && <Chip tone="butter">NPR {deposit} deposit</Chip>}
        </div>
      )}
    </article>
  )
}
