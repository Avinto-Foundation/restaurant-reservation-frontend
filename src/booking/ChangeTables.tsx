import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Button, ButtonLink } from '../components/Button'
import { formatGuests } from '../search/search'
import { BookingShell } from './BookingShell'
import { isNearOwn, isSameVisit, visitOf, type Managed } from './manage'
import type { Place } from './place'
import { TableList } from './TableList'
import { TableMap } from './TableMap'
import { describeTables, isPickable, type Filters, type TableInfo } from './tables'
import { NARROW_ROOM, NARROW_SEAT, useIsNarrow, WIDE_ROOM, WIDE_SEAT, type View } from './tableStep'
import {
  FloorTabs,
  PausedNote,
  TableFilters,
  TableLegend,
  TablesCount,
  ViewSwitch,
} from './TableTools'
import { TryAgain } from './TryAgain'
import { useTableStates } from './useTableStates'
import { changePath, type Visit } from './visit'
import { VisitChips } from './VisitChips'

interface Props {
  managed: Managed
  place: Place
  visit: Visit & { time: string }
}

/**
 * The table map for a booking that changes. Nothing is held: a tap only opens
 * the page that shows what would change.
 */
export function ChangeTables({ managed: { door, booking }, place, visit }: Props) {
  const { restaurant, floors } = place
  const navigate = useNavigate()
  const isNarrow = useIsNarrow()
  const news = useTableStates(restaurant.slug, visit.date, visit.time, visit.partySize, booking)
  const [view, setView] = useState<View>('3d')
  const [filters, setFilters] = useState<Filters>({ area: null, feature: null })
  const [floorId, setFloorId] = useState(
    () => floors.find(({ tables }) => tables.some(({ id }) => id === booking.table))?.id,
  )

  // For the API the guest's own table is "booked", like any other. It cannot say
  // by whom. The live updates leave the own booking out. Without them we offer
  // the table when it is near, and the server decides in the next step.
  const isUnchanged = isSameVisit(visit, visitOf(booking))
  const isNear = news.slot !== null && isNearOwn(booking, news.slot)
  const markOwn = (info: TableInfo): TableInfo => {
    if (info.table.id !== booking.table) return info
    if (isUnchanged) return { ...info, state: 'current' }
    const canStay = info.state === 'available' || (info.state === 'booked' && isNear && !news.knowsOwn)
    return canStay ? { ...info, state: 'own' } : info
  }
  const tables = describeTables(
    floors, news.tables, filters, null, restaurant.default_deposit,
  ).map(markOwn)

  const ownState = tables.find(({ table }) => table.id === booking.table)?.state
  const isOwnTaken = ownState === 'held' || ownState === 'booked'

  const floor = floors.find(({ id }) => id === floorId) ?? floors[0]
  const onFloor = tables.filter((info) => info.floor.id === floor.id)
  const count = tables.filter(isPickable).length
  const isWrongTime = !news.isLoading && !news.error && !news.isPaused && !news.slot
  const pick = (table: string) => navigate(changePath(door, visit, { table }))

  return (
    <BookingShell
      title="Choose a table for your booking"
      name={restaurant.name}
      aside={
        <>
          <VisitChips
            slug={restaurant.slug}
            visit={visit}
            slot={news.slot}
            to={changePath(door, visit)}
          />
          <ViewSwitch view={view} onChange={setView} />
        </>
      }
      look="room"
    >
      <div className={`tables tables-${view === 'list' ? 'list' : 'map'}`}>
        <div className="tables-top">
          <h1>Where would you like to sit?</h1>
          <p className="muted">
            Now you have table {booking.table_number}. Nothing changes before you confirm it in the
            next step.
          </p>
          <TablesCount
            text={
              news.error || news.isPaused
                ? ''
                : news.isLoading
                  ? 'Looking for free tables…'
                  : `${count} ${count === 1 ? 'table' : 'tables'} to choose from`
            }
            about={JSON.stringify([news.isLoading, news.isPaused, filters])}
          />
          <p role="status" className="visually-hidden">
            {isOwnTaken && `Your table ${booking.table_number} is not free at this time.`}
          </p>
          {news.isPaused && <PausedNote />}
          {news.error && <TryAgain error={news.error} onRetry={news.refresh} />}
          {isWrongTime && (
            <div className="note note-problem" role="alert">
              <div>
                <p>
                  <strong>This time cannot be booked.</strong>
                </p>
                <ButtonLink to={changePath(door, visit)} variant="light">
                  Choose another time
                </ButtonLink>
              </div>
            </div>
          )}
          <TableFilters tables={tables} filters={filters} onChange={setFilters} />
        </div>

        <div className="tables-stage">
          <FloorTabs
            floors={floors}
            floorId={floor.id}
            tables={tables}
            isKnown={news.tables !== null}
            onChange={setFloorId}
          />
          {view === 'list' ? (
            <TableList
              tables={onFloor.filter((info) => info.matches)}
              partySize={visit.partySize}
              currency={null}
              picking={null}
              onPick={pick}
            />
          ) : (
            <TableMap
              floor={floor}
              tables={onFloor}
              partySize={visit.partySize}
              currency={null}
              is3D={view !== 'plan'}
              seat={null}
              roomInsets={isNarrow ? NARROW_ROOM : WIDE_ROOM}
              seatInsets={isNarrow ? NARROW_SEAT : WIDE_SEAT}
              chosenId={null}
              isBusy={false}
              onPick={pick}
            />
          )}
        </div>

        {view !== 'list' && <TableLegend hasOwn />}

        <div className="tables-bottom">
          <div className="tables-any">
            <h2>Not fussy?</h2>
            <p>We will choose the best fit for {formatGuests(visit.partySize)}.</p>
            <Button
              disabled={news.error !== null || news.isPaused || isWrongTime}
              onClick={() => pick('any')}
            >
              Any table
            </Button>
          </div>
        </div>
      </div>
    </BookingShell>
  )
}
