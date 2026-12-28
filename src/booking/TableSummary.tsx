import { useMemo, type ReactNode } from 'react'
import { orbitCamera } from '../room/camera'
import { RoomCanvas } from '../room/RoomCanvas'
import { formatGuests } from '../search/search'
import { findTable, type Place } from './place'
import { seatOrbit } from './seat'
import { dateOf, formatLongDate, formatRange } from './visit'

interface Props {
  place: Place | null
  visit: {
    tableId: string
    tableNumber: number
    startsAt: string
    endsAt: string
    partySize: number
  }
  children?: ReactNode
}

/** The card with the view from the table and what is being booked. */
export function TableSummary({ place, visit, children }: Props) {
  const found = findTable(place, visit.tableId)
  const camera = useMemo(
    () => found && orbitCamera(seatOrbit(found.table, found.floor, 0, 0.92)),
    [found],
  )
  return (
    <section className="summary" aria-label="Your table">
      <div className="summary-room">
        {found && camera && <RoomCanvas floor={found.floor} view={camera} />}
      </div>
      <div className="summary-text">
        <h2>
          Table {visit.tableNumber}
          {found?.zone && `, ${found.zone.name}`}
        </h2>
        {place && <p>{place.restaurant.name}</p>}
        <p>
          {formatLongDate(dateOf(visit.startsAt))}
          <br />
          {formatRange(visit.startsAt, visit.endsAt)}, {formatGuests(visit.partySize)}
        </p>
        {children}
      </div>
    </section>
  )
}
