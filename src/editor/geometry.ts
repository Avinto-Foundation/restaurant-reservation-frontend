// The maths of the floor plan. No React here, and no canvas.
//
// x and y are the top-left corner BEFORE rotation, in metres. Objects turn
// around their centre. These are the same rules as layouts/geometry.py.

export interface Point {
  x: number
  y: number
}

export interface Size {
  width: number
  height: number
}

/** Anything on the floor. Areas have no rotation; only tables have a shape. */
export interface Box extends Point, Size {
  rotation?: number
  shape?: string
}

export const GRID = 0.5
/** The server allows 1 cm for rounding errors. */
const TOLERANCE = 0.01
const MIN_SIZE = 0.2

/** Keep whole millimetres, so 0.1 + 0.2 does not become 0.30000000000000004. */
export const round = (value: number) => Math.round(value * 1000) / 1000 || 0

export const snapTo = (value: number, step: number) => Math.round(value / step) * step

/** A whole number from 0 to 359, as the server wants. */
export const normalizeAngle = (degrees: number) => ((Math.round(degrees) % 360) + 360) % 360

export const centreOf = (box: Box): Point => ({
  x: box.x + box.width / 2,
  y: box.y + box.height / 2,
})

export function rotatePoint({ x, y }: Point, degrees: number): Point {
  const a = (degrees * Math.PI) / 180
  return {
    x: x * Math.cos(a) - y * Math.sin(a),
    y: x * Math.sin(a) + y * Math.cos(a),
  }
}

export interface Bounds {
  left: number
  top: number
  right: number
  bottom: number
}

/** The space a box takes after rotation. */
export function boundsOf(box: Box): Bounds {
  const a = ((box.rotation ?? 0) * Math.PI) / 180
  const across = Math.abs(Math.cos(a))
  const down = Math.abs(Math.sin(a))
  const { width: w, height: h } = box
  const isRound = box.shape === 'round' // A circle has no corners.
  const halfW = isRound ? Math.hypot(w * across, h * down) / 2 : (w * across + h * down) / 2
  const halfH = isRound ? Math.hypot(w * down, h * across) / 2 : (w * down + h * across) / 2
  const c = centreOf(box)
  return { left: c.x - halfW, top: c.y - halfH, right: c.x + halfW, bottom: c.y + halfH }
}

export function boundsOfAll(boxes: Box[]): Bounds {
  const all = boxes.map(boundsOf)
  return {
    left: Math.min(...all.map((b) => b.left)),
    top: Math.min(...all.map((b) => b.top)),
    right: Math.max(...all.map((b) => b.right)),
    bottom: Math.max(...all.map((b) => b.bottom)),
  }
}

export function isInsideFloor(box: Box, floor: Size): boolean {
  const b = boundsOf(box)
  return (
    b.left >= -TOLERANCE &&
    b.top >= -TOLERANCE &&
    b.right <= floor.width + TOLERANCE &&
    b.bottom <= floor.height + TOLERANCE
  )
}

/** The four corners after rotation, clockwise from the top left. */
export function cornersOf(box: Box): Point[] {
  const c = centreOf(box)
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => {
    const p = rotatePoint({ x: (sx * box.width) / 2, y: (sy * box.height) / 2 }, box.rotation ?? 0)
    return { x: c.x + p.x, y: c.y + p.y }
  })
}

/** Is the point on the box? `margin` makes thin things easier to hit. */
export function containsPoint(box: Box, point: Point, margin = 0): boolean {
  const c = centreOf(box)
  const p = rotatePoint({ x: point.x - c.x, y: point.y - c.y }, -(box.rotation ?? 0))
  return Math.abs(p.x) <= box.width / 2 + margin && Math.abs(p.y) <= box.height / 2 + margin
}

/**
 * How far to really move a group, so that its top-left edge lands on the grid.
 * Close to the right or bottom wall it lands against that wall instead.
 */
export function snapMove(boxes: Box[], dx: number, dy: number, floor: Size): Point {
  const b = boundsOfAll(boxes)
  const axis = (low: number, high: number, delta: number, limit: number) => {
    const toGrid = snapTo(low + delta, GRID) - low
    const toWall = limit - high
    return Math.abs(toWall - delta) < Math.abs(toGrid - delta) ? toWall : toGrid
  }
  return {
    x: axis(b.left, b.right, dx, floor.width),
    y: axis(b.top, b.bottom, dy, floor.height),
  }
}

export function moveBox<T extends Box>(box: T, dx: number, dy: number): T {
  return { ...box, x: round(box.x + dx), y: round(box.y + dy) }
}

/** Which side a resize handle is on: -1 left/top, 0 middle, 1 right/bottom. */
export interface Handle {
  x: -1 | 0 | 1
  y: -1 | 0 | 1
}

/** Drag one handle to a point. The opposite side stays where it is. */
export function resizeBox<T extends Box>(
  box: T,
  handle: Handle,
  point: Point,
  { snap, keepSquare }: { snap: boolean; keepSquare: boolean },
): T {
  const angle = box.rotation ?? 0
  const c = centreOf(box)
  // Work without rotation: turn the pointer back around the centre.
  const p = rotatePoint({ x: point.x - c.x, y: point.y - c.y }, -angle)
  const anchor = { x: (-handle.x * box.width) / 2, y: (-handle.y * box.height) / 2 }
  const length = (side: number, pointer: number, from: number, old: number) => {
    if (side === 0) return old
    const wanted = (pointer - from) * side
    return snap ? Math.max(GRID, snapTo(wanted, GRID)) : Math.max(MIN_SIZE, wanted)
  }
  let width = round(length(handle.x, p.x, anchor.x, box.width))
  let height = round(length(handle.y, p.y, anchor.y, box.height))
  if (keepSquare) width = height = Math.max(width, height)

  const moved = rotatePoint(
    { x: anchor.x + (handle.x * width) / 2, y: anchor.y + (handle.y * height) / 2 },
    angle,
  )
  return {
    ...box,
    width,
    height,
    x: round(c.x + moved.x - width / 2),
    y: round(c.y + moved.y - height / 2),
  }
}

/** The angle when the rotate handle, which sits above the box, is at a point. */
export function angleTo(box: Box, point: Point, snap: boolean): number {
  const c = centreOf(box)
  const degrees = (Math.atan2(point.y - c.y, point.x - c.x) * 180) / Math.PI + 90
  return normalizeAngle(snap ? snapTo(degrees, 15) : degrees)
}

/** Move a group the shortest way back onto the floor. null: it does not fit. */
export function pushInside(boxes: Box[], floor: Size): Point | null {
  const b = boundsOfAll(boxes)
  if (b.right - b.left > floor.width + TOLERANCE) return null
  if (b.bottom - b.top > floor.height + TOLERANCE) return null
  const push = (low: number, high: number, limit: number) =>
    low < 0 ? -low : high > limit ? limit - high : 0
  return { x: push(b.left, b.right, floor.width), y: push(b.top, b.bottom, floor.height) }
}

/** The smallest area that contains the table's centre: the server's rule. */
export function findZone<Z extends Box & { id: string }>(table: Box, zones: Z[]): Z | null {
  const c = centreOf(table)
  let best: Z | null = null
  for (const zone of zones) {
    const inside =
      zone.x <= c.x && c.x <= zone.x + zone.width && zone.y <= c.y && c.y <= zone.y + zone.height
    if (!inside) continue
    const gap = best ? zone.width * zone.height - best.width * best.height : -1
    if (!best || gap < 0 || (gap === 0 && zone.id < best.id)) best = zone
  }
  return best
}
