import { createProjector, orbitCamera, type Orbit, type Vec3 } from './camera'
import { WALL_HEIGHT } from './scene'

interface Size {
  width: number
  height: number
}

/** Free space around the room, in pixels. */
export interface Insets {
  top: number
  right: number
  bottom: number
  left: number
}

/** The room camera was tuned for a floor of 14 x 13 metres. */
export const roomSize = (floor: Size) => Math.max(floor.width / 14, floor.height / 13)

/**
 * A camera at these angles that shows the whole floor on any screen. The zoom
 * is measured: where do the corners and the tops of the walls land?
 */
export function fitOrbit(
  angles: { yaw: number; pitch: number; distance: number },
  floor: Size,
  canvas: Size,
  insets: Insets,
): Orbit {
  const { width: w, height: h } = floor
  const orbit: Orbit = {
    target: [w / 2, h / 2, 0],
    yaw: angles.yaw,
    pitch: angles.pitch,
    distance: angles.distance * roomSize(floor),
    zoom: 1,
    offsetX: 0,
    offsetY: 0,
  }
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
      (canvas.width - insets.left - insets.right) / (right - left || 1),
      (canvas.height - insets.top - insets.bottom) / (bottom - top || 1),
    ),
  )
  return {
    ...orbit,
    zoom,
    offsetX: (canvas.width / 2 - (left + right) / 2) * zoom + (insets.left - insets.right) / 2,
    offsetY: (canvas.height / 2 - (top + bottom) / 2) * zoom + (insets.top - insets.bottom) / 2,
  }
}
