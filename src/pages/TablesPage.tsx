import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import type { BookableTable } from '../api/bookings'
import { toApiError, type ApiError } from '../api/errors'
import { restaurantsApi } from '../api/restaurants'
import type { FloorLayout, Restaurant, ZoneKind } from '../api/types'
import { BookingShell } from '../booking/BookingShell'
import { holdTable, releaseHold, useHold, type Hold } from '../booking/holdStore'
import { isTemporary } from '../booking/problems'
import { SeatCard } from '../booking/SeatCard'
import { TableList } from '../booking/TableList'
import { TableMap } from '../booking/TableMap'
import {
  AREAS,
  depositText,
  describeTables,
  STATE_STICKERS,
  type Filters,
  type TableInfo,
} from '../booking/tables'
import { TryAgain } from '../booking/TryAgain'
import { UnfinishedBooking } from '../booking/UnfinishedBooking'
import { useLoad } from '../booking/useLoad'
import { useTableStates } from '../booking/useTableStates'
import {
  formatMoney,
  formatSeats,
  hasDeposit,
  readVisit,
  restaurantPath,
  seatPath,
  tablesPath,
  type Visit,
} from '../booking/visit'
import { VisitChips } from '../booking/VisitChips'
import { Button, ButtonLink } from '../components/Button'
import { Dialog } from '../components/Dialog'
import { PixelSticker } from '../components/PixelSticker'
import type { Insets } from '../room/fit'
import { formatGuests } from '../search/search'
import './TablesPage.css'

type View = 'plan' | '3d' | 'list'
const VIEWS: { value: View; name: string }[] = [
  { value: 'plan', name: 'Plan' },
  { value: '3d', name: '3D' },
  { value: 'list', name: 'List' },
]

const NARROW = window.matchMedia('(max-width: 900px)')
const useIsNarrow = () =>
  useSyncExternalStore(
    (listener) => {
      NARROW.addEventListener('change', listener)
      return () => NARROW.removeEventListener('change', listener)
    },
    () => NARROW.matches,
  )

// How much of the map is under the panels. The numbers match TablesPage.css.
const WIDE_ROOM: Insets = { top: 84, right: 384, bottom: 96, left: 24 }
const WIDE_SEAT: Insets = { top: 0, right: 420, bottom: 0, left: 0 }
const NARROW_ROOM: Insets = { top: 16, right: 14, bottom: 84, left: 14 }
const NARROW_SEAT: Insets = { top: 0, right: 0, bottom: 0, left: 0 }

/** Somebody else was faster. The server suggests similar tables. */
interface Taken {
  message: string
  alternatives: BookableTable[]
}

interface TablesProps {
  restaurant: Restaurant
  floors: FloorLayout[]
  visit: Visit & { time: string }
  /** The held table, while we show the view from its seat. */
  hold: Hold | null
}

function Tables({ restaurant, floors, visit, hold }: TablesProps) {
  const { slug, currency } = restaurant
  const navigate = useNavigate()
  const isNarrow = useIsNarrow()
  const news = useTableStates(slug, visit.date, visit.time, visit.partySize)
  const { refresh } = news
  const [view, setView] = useState<View>('3d')
  const [floorId, setFloorId] = useState(floors[0].id)
  const [filters, setFilters] = useState<Filters>({ area: null, feature: null })
  /** The table that we are asking for right now. */
  const [picking, setPicking] = useState<string | null>(null)
  const [problem, setProblem] = useState<{ error: ApiError; table: string } | null>(null)
  const [taken, setTaken] = useState<Taken | null>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)

  const tables = describeTables(
    floors, news.tables, filters, hold?.tableId ?? picking, restaurant.default_deposit,
  )
  const held = hold ? tables.find(({ table }) => table.id === hold.tableId) : undefined
  // Stay on the floor of the held table, also after going back to the room.
  if (held && held.floor.id !== floorId) setFloorId(held.floor.id)
  const floor = held?.floor ?? floors.find(({ id }) => id === floorId) ?? floors[0]
  const onFloor = tables.filter((info) => info.floor.id === floor.id)

  const isFree = (info: TableInfo) => info.state === 'available' && info.matches
  const freeCount = tables.filter(isFree).length
  const areas = [...new Set(tables.flatMap(({ zone }) => zone?.kind ?? []))]
  const features = [...new Set(tables.flatMap(({ table }) => table.features))].sort()
  const deposits = tables
    .filter((info) => info.state !== 'unsuitable' && hasDeposit(info.deposit))
    .map((info) => Number(info.deposit))
  const isFiltered = Boolean(filters.area || filters.feature)

  // The guest may leave while we wait for the answer. Then nobody needs it.
  const isHere = useRef(false)
  useEffect(() => {
    isHere.current = true
    return () => {
      isHere.current = false
    }
  }, [])

  // Back in the whole room: the card that had the focus is gone.
  const wasSeated = useRef(Boolean(hold))
  useEffect(() => {
    if (wasSeated.current && !hold) {
      titleRef.current?.focus({ preventScroll: true })
      refresh()
    }
    wasSeated.current = Boolean(hold)
  }, [hold, refresh])

  async function pick(table: string) {
    if (picking) return
    setPicking(table)
    setProblem(null)
    setTaken(null)
    try {
      const next = await holdTable(slug, visit, table)
      if (!isHere.current) return void releaseHold(next)
      if (!hold) navigate(seatPath(slug, visit))
    } catch (caught) {
      const error = toApiError(caught)
      if (error.code === 'table_taken') {
        const { alternatives = [] } = error.body as Partial<Taken>
        setTaken({ message: error.message, alternatives })
      } else {
        setProblem({ error, table })
      }
    } finally {
      setPicking(null)
      refresh()
    }
  }

  const seeRoom = () => navigate(tablesPath(slug, visit))

  const toggle = <T extends keyof Filters>(name: T, value: Filters[T]) =>
    setFilters((old) => ({ ...old, [name]: value }))

  const header = (
    <>
      <VisitChips slug={slug} visit={visit} slot={news.slot} />
      {!hold && (
        <div className="segments" role="group" aria-label="How to see the tables">
          {VIEWS.map(({ value, name }) => (
            <button
              key={value}
              type="button"
              aria-pressed={view === value}
              onClick={() => setView(value)}
            >
              {name}
            </button>
          ))}
        </div>
      )}
    </>
  )

  const status = news.error
    ? ''
    : news.isLoading
      ? 'Looking for free tables…'
      : `${freeCount} free ${freeCount === 1 ? 'table' : 'tables'}${isFiltered ? ' for your filters' : ''}`

  // The time was not free any more, or never a start time of this restaurant.
  const isWrongTime = !hold && !news.isLoading && !news.error && !news.slot

  return (
    <BookingShell
      title={hold ? `Table ${hold.tableNumber} at ${restaurant.name}` : `Tables at ${restaurant.name}`}
      name={<Link to={restaurantPath(slug, visit)}>{restaurant.name}</Link>}
      aside={header}
      look="room"
    >
      <div className={`tables tables-${hold ? 'seat' : view === 'list' ? 'list' : 'map'}`}>
        {!hold && (
          <div className="tables-top">
            <UnfinishedBooking />
            <h1 ref={titleRef} tabIndex={-1}>
              Where would you like to sit?
            </h1>
            <p className="muted tables-hint">
              {view === 'list' ? 'Pick a table' : 'Tap a table'} and you will be taken to that seat.
            </p>
            <p role="status" className="tables-count">
              {status}
            </p>
            {news.error && <TryAgain error={news.error} onRetry={refresh} />}
            {isWrongTime && (
              <div className="note note-problem" role="alert">
                <div>
                  <p>
                    <strong>This time cannot be booked any more.</strong>
                  </p>
                  <ButtonLink to={restaurantPath(slug, visit)} variant="light">
                    Choose another time
                  </ButtonLink>
                </div>
              </div>
            )}
            {problem &&
              (isTemporary(problem.error) ? (
                <TryAgain
                  error={problem.error}
                  onRetry={() => pick(problem.table)}
                  busy={picking !== null}
                />
              ) : (
                <p role="alert" className="note note-problem">
                  {Object.values(problem.error.fields)[0] ?? problem.error.message}
                </p>
              ))}
            <div role="group" aria-label="Area">
              <p className="tables-label" aria-hidden="true">
                Area
              </p>
              <div className="tables-areas">
                <button type="button" aria-pressed={!filters.area} onClick={() => toggle('area', null)}>
                  All
                </button>
                {areas.map((kind: ZoneKind) => (
                  <button
                    key={kind}
                    type="button"
                    aria-pressed={filters.area === kind}
                    onClick={() => toggle('area', kind)}
                  >
                    <PixelSticker name={AREAS[kind].sticker} size={19} />
                    {AREAS[kind].name}
                  </button>
                ))}
              </div>
            </div>
            {features.length > 0 && (
              <div className="tables-feature">
                <label htmlFor="feature" className="tables-label">
                  Feature
                </label>
                <select
                  id="feature"
                  className="field-control"
                  value={filters.feature ?? ''}
                  onChange={(e) => toggle('feature', e.target.value || null)}
                >
                  <option value="">Any</option>
                  {features.map((feature) => (
                    <option key={feature}>{feature}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        <div className="tables-stage">
          {!hold && (
            <div className="tables-floors" role="group" aria-label="Floor">
              {floors.map((one) => {
                const free = tables.filter((info) => info.floor.id === one.id && isFree(info)).length
                return (
                  <button
                    key={one.id}
                    type="button"
                    aria-pressed={one.id === floor.id}
                    onClick={() => setFloorId(one.id)}
                  >
                    {one.name}
                    {news.tables && `, ${free} free`}
                  </button>
                )
              })}
            </div>
          )}
          {view === 'list' && !hold ? (
            <TableList
              tables={onFloor.filter((info) => info.matches)}
              partySize={visit.partySize}
              currency={currency}
              isBusy={picking !== null}
              onPick={pick}
            />
          ) : (
            <>
              <TableMap
                floor={floor}
                tables={onFloor}
                partySize={visit.partySize}
                currency={currency}
                is3D={view !== 'plan'}
                seat={held?.table ?? null}
                roomInsets={isNarrow ? NARROW_ROOM : WIDE_ROOM}
                seatInsets={isNarrow ? NARROW_SEAT : WIDE_SEAT}
                isBusy={picking !== null}
                onPick={pick}
              />
              {hold && (
                <>
                  <div className="tables-back">
                    <Button variant="light" onClick={seeRoom}>
                      See whole room
                    </Button>
                  </div>
                  <p className="tables-look">Drag to look around</p>
                </>
              )}
            </>
          )}
        </div>

        {!hold && view !== 'list' && (
          <ul className="tables-legend" aria-label="What the signs mean">
            {(['available', 'held', 'booked', 'unsuitable'] as const).map((state) => (
              <li key={state}>
                <PixelSticker name={STATE_STICKERS[state]} size={18} />
                {{ available: 'Free', held: 'On hold', booked: 'Booked', unsuitable: 'Wrong size' }[state]}
              </li>
            ))}
          </ul>
        )}

        {hold ? (
          <SeatCard
            hold={hold}
            info={held}
            isBusy={picking !== null}
            error={problem?.error ?? null}
            onHoldAgain={() => pick(hold.tableId)}
            onSeeRoom={seeRoom}
          />
        ) : (
          <div className="tables-bottom">
            {deposits.length > 0 && (
              <div>
                <p className="tables-label">Good to know</p>
                <p>
                  Some tables ask for a deposit, from{' '}
                  {formatMoney(String(Math.min(...deposits)), currency)}. It comes off your final
                  bill.
                </p>
              </div>
            )}
            <div className="tables-any">
              <h2>Not fussy?</h2>
              <p>
                We will choose the best fit for {formatGuests(visit.partySize)}
                {isFiltered ? ', in any area' : ''}.
              </p>
              <Button
                busy={picking !== null}
                disabled={!news.tables || !news.slot}
                onClick={() => pick('any')}
              >
                Any table
              </Button>
            </div>
          </div>
        )}
      </div>

      {taken && (
        <Dialog
          title={taken.alternatives.length ? 'Somebody was faster' : 'No table is free'}
          onClose={() => setTaken(null)}
          actions={
            <>
              {taken.alternatives.map((table) => (
                <Button key={table.id} onClick={() => pick(table.id)}>
                  Table {table.number}: {similarText(table, floors, currency)}
                </Button>
              ))}
              {taken.alternatives.length === 0 && (
                <ButtonLink to={restaurantPath(slug, visit)}>Choose another time</ButtonLink>
              )}
              <Button variant="light" onClick={() => setTaken(null)}>
                See all tables
              </Button>
            </>
          }
        >
          <p>{taken.message}</p>
          {taken.alternatives.length > 0 && <p>These free tables are similar:</p>}
        </Dialog>
      )}
    </BookingShell>
  )
}

function similarText(table: BookableTable, floors: FloorLayout[], currency: string): string {
  const zone = floors.flatMap(({ zones }) => zones).find(({ id }) => id === table.zone)
  return [zone?.name, formatSeats(table), depositText(table.deposit, currency)]
    .filter(Boolean)
    .join(', ')
}

/** Pick a table on the plan, in 3D or in a list, and see the view from it. */
export function TablesPage() {
  const { slug = '' } = useParams()
  const [params] = useSearchParams()
  const hold = useHold()
  const { data, error, reload } = useLoad(slug, async (signal) => {
    const [restaurant, floors] = await Promise.all([
      restaurantsApi.get(slug, signal),
      restaurantsApi.floors(slug, signal),
    ])
    return { restaurant, floors: floors.sort((a, b) => a.position - b.position) }
  })

  if (error || !data || data.floors.length === 0) {
    return (
      <BookingShell title="Pick a table" look="page">
        <div className="tables-message">
          {error && isTemporary(error) ? (
            <TryAgain error={error} onRetry={reload} />
          ) : error || data ? (
            <>
              <h1>There is no table map here</h1>
              <p role="status">This restaurant does not take online bookings yet.</p>
              <ButtonLink to="/restaurants">See all restaurants</ButtonLink>
            </>
          ) : (
            <p role="status">Setting the tables…</p>
          )}
        </div>
      </BookingShell>
    )
  }

  const visit = readVisit(params, data.restaurant.timezone)
  const { time } = visit
  if (!time) return <Navigate to={restaurantPath(slug, visit)} replace />

  const isSeat = params.has('seat')
  const seated = isSeat && hold?.slug === slug ? hold : null
  // For example "Forward" after the table was given back, or an old link.
  if (isSeat && !seated) return <Navigate to={tablesPath(slug, visit)} replace />
  return (
    <Tables
      restaurant={data.restaurant}
      floors={data.floors}
      visit={{ ...visit, time }}
      hold={seated}
    />
  )
}
