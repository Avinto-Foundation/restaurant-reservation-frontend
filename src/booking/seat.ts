import type { FloorLayout, FloorTable } from '../api/types'
import { seatCamera, subtract, type Orbit } from '../room/camera'

const centreOf = (box: { x: number; y: number; width: number; height: number }) => ({
  x: box.x + box.width / 2,
  y: box.y + box.height / 2,
})

/** What a guest at this table would like to see. */
function lookAt(table: FloorTable, floor: FloorLayout) {
  const from = centreOf(table)
  const nearest = (kind: 'stage' | 'window') =>
    floor.items
      .filter((item) => item.kind === kind)
      .map(centreOf)
      .sort(
        (a, b) =>
          Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y),
      )[0]
  const zone = floor.zones.find(({ id }) => id === table.zone)
  const special =
    zone?.kind === 'stage' || zone?.kind === 'window' ? nearest(zone.kind) : undefined
  if (special) return special
  const middle = { x: floor.width / 2, y: floor.height / 2 }
  const isInMiddle = Math.hypot(middle.x - from.x, middle.y - from.y) < 2
  return isInMiddle ? { x: middle.x, y: 0 } : middle
}

/**
 * The view from a seat, written as an orbit so that the camera can fly there.
 * `turn` looks to the side, in degrees, without leaving the seat.
 */
export function seatOrbit(table: FloorTable, floor: FloorLayout, turn: number, zoom: number): Orbit {
  const { x, y } = centreOf(table)
  const look = lookAt(table, floor)
  const { eye, target } = seatCamera(x, y, look.x, look.y)
  const [dx, dy, dz] = subtract(target, eye)
  const flat = Math.hypot(dx, dy)
  const heading = Math.atan2(dy, dx) + (turn * Math.PI) / 180
  const [tx, ty] = [eye[0] + flat * Math.cos(heading), eye[1] + flat * Math.sin(heading)]
  return {
    target: [tx, ty, target[2]],
    yaw: (Math.atan2(eye[0] - tx, eye[1] - ty) * 180) / Math.PI,
    pitch: (Math.atan2(-dz, flat) * 180) / Math.PI,
    distance: Math.hypot(flat, dz),
    zoom,
    offsetX: 0,
    offsetY: 0,
  }
}
