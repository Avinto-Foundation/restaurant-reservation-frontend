import { Link } from 'react-router'
import { Chip } from '../components/Chip'
import { formatDate, formatGuests, formatTime } from '../search/search'
import { formatRange, restaurantPath, type Visit } from './visit'

interface Props {
  slug: string
  visit: Visit
  /** Known after the server answered. Then the end time is shown too. */
  slot?: { starts_at: string; ends_at: string } | null
  /** Where the guest can choose again. The restaurant's page without it. */
  to?: string
}

/** The date, time and guests. A click goes back to change them. */
export function VisitChips({ slug, visit, slot, to }: Props) {
  return (
    <Link to={to ?? restaurantPath(slug, visit)} className="booking-visit">
      <Chip>{formatDate(visit.date)}</Chip>
      {visit.time && (
        <Chip>{slot ? formatRange(slot.starts_at, slot.ends_at) : formatTime(visit.time)}</Chip>
      )}
      <Chip>{formatGuests(visit.partySize)}</Chip>
      <span className="visually-hidden">Change date, time or guests</span>
    </Link>
  )
}
