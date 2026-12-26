import { useMemo } from 'react'
import { roomCamera, type Camera, type RoomView } from './camera'
import { SceneCanvas, type Marker } from './SceneCanvas'
import { buildRoom, type RoomFloor, type TableState } from './scene'

interface Props {
  floor: RoomFloor
  /** A ready-made view, or your own camera (for example seatCamera). */
  view?: RoomView | Camera
  tableStates?: Record<string, TableState>
  themeColor?: string
  label?: string
  markers?: Marker[]
}

/** A restaurant floor in 3D. It takes the same data the API sends. */
export function RoomCanvas({
  floor,
  view = 'room',
  tableStates,
  themeColor,
  label,
  markers,
}: Props) {
  // Building is the slow part, so only do it again when the data changes.
  const scene = useMemo(
    () => buildRoom(floor, { tableStates, themeColor }),
    [floor, tableStates, themeColor],
  )
  const camera = useMemo(
    () => (typeof view === 'string' ? roomCamera(view, floor) : view),
    [view, floor],
  )
  return <SceneCanvas scene={scene} camera={camera} label={label} markers={markers} />
}
