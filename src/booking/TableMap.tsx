import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
} from 'react'
import type { FloorLayout, FloorTable } from '../api/types'
import { PixelSticker } from '../components/PixelSticker'
import { createProjector, mixOrbits, orbitCamera, type Orbit, type Vec3 } from '../room/camera'
import { fitOrbit, type Insets } from '../room/fit'
import { ease, useAnimatedNumber } from '../room/motion'
import { SceneCanvas, type Marker } from '../room/SceneCanvas'
import { buildRoom } from '../room/scene'
import { seatOrbit } from './seat'
import { isPickable, ROOM_STATES, spokenTable, STATE_STICKERS, type TableInfo } from './tables'
import './TableMap.css'

interface Point {
  x: number
  y: number
}

/** Zoom and pan by hand, on top of "the whole floor fits". */
interface Move {
  zoom: number
  x: number
  y: number
}

const START: Move = { zoom: 1, x: 0, y: 0 }
const MAX_ZOOM = 5
const PLAN = { yaw: 0, pitch: 90, distance: 46 }
const ROOM = { yaw: 0, pitch: 40, distance: 24 }
const PHONE_WIDTH = 760

interface Props {
  floor: FloorLayout
  tables: TableInfo[]
  partySize: number
  /** null does not show deposits: a change of a booking never costs more. */
  currency: string | null
  is3D: boolean
  /** The table whose view we show, or null for the whole room. */
  seat: FloorTable | null
  /** Pixels that panels cover, in the whole room and at the seat. */
  roomInsets: Insets
  seatInsets: Insets
  /** Phones: the table whose card is open. */
  chosenId: string | null
  /** While a table is being held, no other one can be picked. */
  isBusy: boolean
  onPick: (tableId: string) => void
}

/**
 * The floor from above, in 3D, or from one seat. It is one camera that moves.
 * The tables are real buttons on top of the drawing, so they work with a
 * keyboard and a screen reader.
 */
export function TableMap({
  floor, tables, partySize, currency, is3D, seat, roomInsets, seatInsets, chosenId, isBusy, onPick,
}: Props) {
  const boxRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [move, setMove] = useState(START)
  const [turn, setTurn] = useState(0)

  // A new floor starts with the whole room again, and a new seat looks ahead.
  const [lastFloor, setLastFloor] = useState(floor.id)
  if (lastFloor !== floor.id) {
    setLastFloor(floor.id)
    setMove(START)
  }
  // Remember the last seat, for the flight back.
  const [lastSeat, setLastSeat] = useState(seat)
  if (seat && seat !== lastSeat) {
    setLastSeat(seat)
    if (seat.id !== lastSeat?.id) setTurn(0)
  }

  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    const observer = new ResizeObserver(() =>
      setSize({ width: box.clientWidth, height: box.clientHeight }),
    )
    observer.observe(box)
    return () => observer.disconnect()
  }, [])

  const toRoom = useAnimatedNumber(is3D ? 1 : 0, 700)
  const toSeat = useAnimatedNumber(seat ? 1 : 0, 1300)

  /** Keep some of the room in sight, however far somebody drags. */
  const limit = useCallback(
    (next: Move): Move => {
      const zoom = Math.min(MAX_ZOOM, Math.max(1, next.zoom))
      const [maxX, maxY] = [(size.width / 2) * zoom, (size.height / 2) * zoom]
      return {
        zoom,
        x: zoom === 1 ? 0 : Math.min(maxX, Math.max(-maxX, next.x)),
        y: zoom === 1 ? 0 : Math.min(maxY, Math.max(-maxY, next.y)),
      }
    },
    [size],
  )

  /** Zoom so that the place under the pointer stays there. */
  const zoomAt = useCallback(
    (pointer: Point, factor: number) =>
      setMove((old) => {
        const zoom = Math.min(MAX_ZOOM, Math.max(1, old.zoom * factor))
        const k = zoom / old.zoom
        const at = { x: pointer.x - size.width / 2, y: pointer.y - size.height / 2 }
        return limit({ zoom, x: at.x - k * (at.x - old.x), y: at.y - k * (at.y - old.y) })
      }),
    [limit, size],
  )

  const camera = useMemo(() => {
    const flat = mixOrbits(
      fitOrbit(PLAN, floor, size, roomInsets),
      fitOrbit(ROOM, floor, size, roomInsets),
      ease(toRoom),
    )
    const whole: Orbit = {
      ...flat,
      zoom: flat.zoom * move.zoom,
      offsetX: flat.offsetX * move.zoom + move.x,
      offsetY: flat.offsetY * move.zoom + move.y,
    }
    if (!lastSeat || toSeat === 0) return orbitCamera(whole)
    const at = seatOrbit(lastSeat, floor, turn, size.width < PHONE_WIDTH ? 1.5 : 0.92)
    at.offsetX = (seatInsets.left - seatInsets.right) / 2
    at.offsetY = (seatInsets.top - seatInsets.bottom) / 2
    return orbitCamera(mixOrbits(whole, at, ease(toSeat)))
  }, [floor, size, roomInsets, seatInsets, toRoom, toSeat, move, lastSeat, turn])

  // Building the room is slow, so only do it when a state really changes.
  const states = tables.map(({ table, state }) => `${table.id}=${ROOM_STATES[state]}`).join()
  const scene = useMemo(
    () =>
      buildRoom(floor, {
        tableStates: Object.fromEntries(states.split(',').map((pair) => pair.split('='))),
      }),
    [floor, states],
  )

  /* ---------- Touch, mouse and keyboard ---------- */

  const pointers = useRef(new Map<number, Point>())
  const wasDragged = useRef(false)
  const start = useRef<Point>({ x: 0, y: 0 })

  const pointOf = (event: { clientX: number; clientY: number }): Point => {
    const box = boxRef.current!.getBoundingClientRect()
    return { x: event.clientX - box.left, y: event.clientY - box.top }
  }

  // The browser only lets us stop scrolling with a listener like this one.
  useEffect(() => {
    const box = boxRef.current
    if (!box || seat) return
    const onWheel = (event: WheelEvent) => {
      // Without Ctrl the wheel scrolls the page, as people expect.
      if (!event.ctrlKey && !event.metaKey) return
      event.preventDefault()
      const lines = event.deltaMode === 1 ? event.deltaY * 30 : event.deltaY
      const rect = box.getBoundingClientRect()
      zoomAt({ x: event.clientX - rect.left, y: event.clientY - rect.top }, Math.exp(-lines * 0.004))
    }
    box.addEventListener('wheel', onWheel, { passive: false })
    return () => box.removeEventListener('wheel', onWheel)
  }, [seat, zoomAt])

  function onPointerDown(event: PointerEvent) {
    if (event.button !== 0) return
    if (pointers.current.size === 0) {
      wasDragged.current = false
      start.current = pointOf(event)
    }
    pointers.current.set(event.pointerId, pointOf(event))
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const old = pointers.current.get(event.pointerId)
    if (!old) return
    const now = pointOf(event)
    if (!wasDragged.current && pointers.current.size === 1) {
      // A shaky tap is not a drag.
      if (Math.hypot(now.x - start.current.x, now.y - start.current.y) < 6) return
    }
    wasDragged.current = true
    event.currentTarget.setPointerCapture(event.pointerId)
    const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1]
    pointers.current.set(event.pointerId, now)

    if (seat) {
      if (!other) setTurn((angle) => angle - (now.x - old.x) * 0.25)
      return
    }
    if (!other) {
      return setMove((m) => limit({ ...m, x: m.x + now.x - old.x, y: m.y + now.y - old.y }))
    }
    // Two fingers: zoom around the middle, and move with it.
    const before = Math.hypot(old.x - other.x, old.y - other.y) || 1
    const after = Math.hypot(now.x - other.x, now.y - other.y) || 1
    zoomAt({ x: (now.x + other.x) / 2, y: (now.y + other.y) / 2 }, after / before)
    setMove((m) => limit({ ...m, x: m.x + (now.x - old.x) / 2, y: m.y + (now.y - old.y) / 2 }))
  }

  const onPointerEnd = (event: PointerEvent) => pointers.current.delete(event.pointerId)

  /** The end of a drag must not pick the table under the finger. */
  function onClickCapture(event: MouseEvent) {
    if (!wasDragged.current || event.detail === 0) return
    wasDragged.current = false
    event.stopPropagation()
    event.preventDefault()
  }

  /** After zooming, a table that gets the focus may be outside the picture. */
  function showTable(at: Vec3) {
    const { toView, toScreen } = createProjector(camera, size.width, size.height)
    const [x, y] = toScreen(toView(at))
    const isInside =
      x > roomInsets.left && x < size.width - roomInsets.right &&
      y > roomInsets.top / 2 && y < size.height - roomInsets.bottom / 2
    if (isInside) return
    setMove((m) =>
      limit({
        ...m,
        x: m.x + (size.width + roomInsets.left - roomInsets.right) / 2 - x,
        y: m.y + size.height / 2 - y,
      }),
    )
  }

  const zoomBy = (factor: number) =>
    zoomAt(
      {
        x: (size.width + roomInsets.left - roomInsets.right) / 2,
        y: (size.height + roomInsets.top - roomInsets.bottom) / 2,
      },
      factor,
    )

  const markers: Marker[] =
    toSeat > 0
      ? []
      : tables.map((info) => {
          const { table, state, matches } = info
          const at: Vec3 = [
            table.x + table.width / 2,
            table.y + table.height / 2,
            0.8 + 0.85 * ease(toRoom),
          ]
          const label = spokenTable(info, partySize, currency)
          const isChosen = table.id === chosenId
          const look = (
            <>
              {state !== 'unknown' && (
                <PixelSticker name={STATE_STICKERS[isChosen && isPickable(info) ? 'selected' : state]} size={17} />
              )}
              {table.number}
            </>
          )
          return {
            id: table.id,
            at,
            // Always a button: when somebody takes the table, its colour fades
            // and the keyboard focus stays here.
            content: isPickable(info) ? (
              <button
                type="button"
                className={`table-tag table-tag-${isChosen ? 'selected' : state}`}
                aria-label={label}
                aria-pressed={chosenId === null ? undefined : isChosen}
                aria-disabled={isBusy || undefined}
                onClick={() => !isBusy && onPick(table.id)}
                onFocus={() => showTable(at)}
              >
                {look}
              </button>
            ) : (
              <button
                type="button"
                className={`table-tag table-tag-off table-tag-${matches ? state : 'other'}`}
                aria-label={matches ? label : `${label}, does not fit your filters`}
                aria-disabled
                tabIndex={-1}
              >
                {look}
              </button>
            ),
          }
        })

  return (
    <div className="table-map">
      <div
        ref={boxRef}
        className="table-map-room"
        role="group"
        aria-label={seat ? `The view from table ${seat.number}` : `Map of ${floor.name}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onClickCapture={onClickCapture}
      >
        <SceneCanvas scene={scene} camera={camera} markers={markers} />
      </div>
      <div
        className="table-map-tools"
        role="group"
        aria-label={seat ? 'Look around' : 'Zoom'}
        style={{ right: (seat ? seatInsets.right : roomInsets.right) + 12 }}
      >
        {seat ? (
          <>
            <button type="button" onClick={() => setTurn((angle) => angle - 20)}>
              Look left
            </button>
            <button type="button" onClick={() => setTurn((angle) => angle + 20)}>
              Look right
            </button>
          </>
        ) : (
          <>
            <button type="button" aria-label="Zoom out" onClick={() => zoomBy(1 / 1.4)}>
              −
            </button>
            <button type="button" aria-label="Zoom in" onClick={() => zoomBy(1.4)}>
              +
            </button>
            <button type="button" onClick={() => setMove(START)}>
              Fit
            </button>
          </>
        )}
      </div>
    </div>
  )
}
