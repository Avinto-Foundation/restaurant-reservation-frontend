import { createProjector, orbitCamera, type Orbit, type Vec3 } from '../room/camera'
import { WALL_HEIGHT } from '../room/scene'
import type { Point, Size } from './geometry'

/** What part of the plan we see: a zoom and the floor point in the middle. */
export interface PlanView {
  /** Pixels for one metre. */
  scale: number
  x: number
  y: number
}

/** Free space around the plan: the walls, the floor tabs and the toolbar. */
const PADDING = { side: 56, top: 84 }
const MAX_SCALE = 200

/** The biggest view that shows the whole floor. */
export function fitView(floor: Size, canvas: Size): PlanView {
  const scale = Math.min(
    (canvas.width - 2 * PADDING.side) / floor.width,
    (canvas.height - 2 * PADDING.top) / floor.height,
  )
  return { scale: Math.max(scale, 1), x: floor.width / 2, y: floor.height / 2 }
}

export const toScreen = (view: PlanView, canvas: Size, p: Point): Point => ({
  x: canvas.width / 2 + (p.x - view.x) * view.scale,
  y: canvas.height / 2 + (p.y - view.y) * view.scale,
})

export const toFloor = (view: PlanView, canvas: Size, p: Point): Point => ({
  x: view.x + (p.x - canvas.width / 2) / view.scale,
  y: view.y + (p.y - canvas.height / 2) / view.scale,
})

/** Zoom so that the floor point under the pointer stays under the pointer. */
export function zoomAt(
  view: PlanView,
  canvas: Size,
  pointer: Point,
  factor: number,
  fitScale: number,
): PlanView {
  const scale = Math.min(MAX_SCALE, Math.max(fitScale / 2, view.scale * factor))
  const fixed = toFloor(view, canvas, pointer)
  return {
    scale,
    x: fixed.x - (pointer.x - canvas.width / 2) / scale,
    y: fixed.y - (pointer.y - canvas.height / 2) / scale,
  }
}


const roomSize = (floor: Size) => Math.max(floor.width / 14, floor.height / 13)
/** The room camera multiplies its zoom by this. */
const zoomUnit = (canvas: Size) => Math.min(canvas.height, canvas.width / 1.4) || 1

/** Width of the panels. The canvas runs under them, up to the window's edge. */
export const PANELS = { left: 264, right: 316 }

/** The same view for the 3D camera: high above the floor, looking down. */
export function planOrbit(view: PlanView, floor: Size, canvas: Size): Orbit {
  const distance = 46 * roomSize(floor)
  return {
    target: [floor.width / 2, floor.height / 2, 0],
    yaw: 0,
    pitch: 90,
    distance,
    zoom: (view.scale * distance) / zoomUnit(canvas),
    offsetX: (floor.width / 2 - view.x) * view.scale + (PANELS.left - PANELS.right) / 2,
    offsetY: (floor.height / 2 - view.y) * view.scale,
  }
}

export interface Turn {
  yaw: number
  pitch: number
  zoom: number
}

/** The "corner" view of the design. */
export const START_TURN: Turn = { yaw: 40, pitch: 33, zoom: 1 }

/** Turn by hand. The camera never goes under the floor. */
export const turnBy = (turn: Turn, yaw: number, pitch: number): Turn => ({
  ...turn,
  yaw: turn.yaw + yaw,
  pitch: Math.min(85, Math.max(12, turn.pitch + pitch)),
})

export const zoomTurn = (turn: Turn, factor: number): Turn => ({
  ...turn,
  zoom: Math.min(3, Math.max(0.5, turn.zoom * factor)),
})

/**
 * The room in 3D. The zoom is measured, so that any floor fits on any screen
 * in the first view. `covered`: pixels on the right that are under a card.
 */
export function roomOrbit(turn: Turn, floor: Size, covered: number, canvas: Size): Orbit {
  const { width: w, height: h } = floor
  const orbit: Orbit = {
    target: [w / 2, h / 2, 0],
    ...START_TURN,
    distance: 23.9 * roomSize(floor),
    offsetX: 0,
    offsetY: 0,
  }
  // Where do the corners of the floor and the tops of the walls land?
  const { toView, toScreen } = createProjector(orbitCamera(orbit), canvas.width, canvas.height)
  const corners: Vec3[] = [
    [0, 0, WALL_HEIGHT], [w, 0, WALL_HEIGHT], [0, h, WALL_HEIGHT],
    [0, h, 0], [w, 0, 0], [w, h, 0],
  ]
  const spots = corners.map((corner) => toScreen(toView(corner)))
  const xs = spots.map(([x]) => x)
  const ys = spots.map(([, y]) => y)
  const [left, right] = [Math.min(...xs), Math.max(...xs)]
  const [top, bottom] = [Math.min(...ys), Math.max(...ys)]
  const zoom = Math.max(
    0.1,
    Math.min(
      (canvas.width - covered - 60) / (right - left || 1),
      (canvas.height - 150) / (bottom - top || 1),
    ),
  )
  return {
    ...orbit,
    yaw: turn.yaw,
    pitch: turn.pitch,
    zoom: zoom * turn.zoom,
    offsetX: (canvas.width / 2 - (left + right) / 2) * zoom - covered / 2,
    offsetY: (canvas.height / 2 - (top + bottom) / 2) * zoom - 8,
  }
}
