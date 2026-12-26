export type Vec3 = readonly [x: number, y: number, z: number]

/** Where we stand, what we look at, and how far we zoom in. */
export interface Camera {
  eye: Vec3
  target: Vec3
  zoom: number
  /** Moves the picture on the canvas, in pixels. */
  offsetX?: number
  offsetY?: number
}

export type RoomView = 'room' | 'top' | 'corner' | 'hero'

// These were tuned by hand for a floor of 14 x 13 metres.
const BASE_WIDTH = 14
const BASE_HEIGHT = 13

const VIEWS: Record<RoomView, Camera> = {
  room: { eye: [7, 24.5, 15.5], target: [7, 6.1, 0], zoom: 1.62 },
  top: { eye: [7, 6.52, 46], target: [7, 6.5, 0], zoom: 3.1 },
  corner: { eye: [19.5, 21, 13], target: [6.7, 5.6, 0], zoom: 1.72 },
  hero: { eye: [18.5, 20.5, 12.5], target: [7.2, 6, 0], zoom: 1.36, offsetY: -22 },
}

export const SHOP_CAMERA: Camera = {
  eye: [4.2, 11, 5.2],
  target: [0, 0.6, 1.15],
  zoom: 2.05,
}

/** Move a ready-made view back (or closer) so any floor size fits. */
export function roomCamera(
  view: RoomView,
  floor: { width: number; height: number },
): Camera {
  const scale = Math.max(floor.width / BASE_WIDTH, floor.height / BASE_HEIGHT)
  const fit = ([x, y, z]: Vec3): Vec3 => [
    floor.width / 2 + (x - BASE_WIDTH / 2) * scale,
    floor.height / 2 + (y - BASE_HEIGHT / 2) * scale,
    z * scale,
  ]
  const base = VIEWS[view]
  return { ...base, eye: fit(base.eye), target: fit(base.target) }
}

/** Stand just behind a seat at (x, y), looking towards a point. */
export function seatCamera(x: number, y: number, lookX: number, lookY: number): Camera {
  const length = Math.hypot(lookX - x, lookY - y) || 1
  const dx = (lookX - x) / length
  const dy = (lookY - y) / length
  return {
    eye: [x - dx * 1.75, y - dy * 1.75, 1.62],
    target: [x + dx * 3, y + dy * 3, 0.98],
    zoom: 0.92,
  }
}

/** A camera described by its angles around a target, like a drone. */
export interface Orbit {
  target: Vec3
  /** Turn around the target, in degrees. 0 looks from the front. */
  yaw: number
  /** Height angle in degrees. 90 looks straight down. */
  pitch: number
  distance: number
  zoom: number
  offsetX: number
  offsetY: number
}

export function orbitCamera(orbit: Orbit): Camera {
  const yaw = (orbit.yaw * Math.PI) / 180
  // Exactly 90 degrees would leave the camera without a direction for "up".
  const pitch = (Math.min(orbit.pitch, 89.97) * Math.PI) / 180
  const flat = orbit.distance * Math.cos(pitch)
  const [x, y, z] = orbit.target
  return {
    eye: [
      x + flat * Math.sin(yaw),
      y + flat * Math.cos(yaw),
      z + orbit.distance * Math.sin(pitch),
    ],
    target: orbit.target,
    zoom: orbit.zoom,
    offsetX: orbit.offsetX,
    offsetY: orbit.offsetY,
  }
}

/**
 * Part of the way from a to b; k goes from 0 to 1. Mixing angles instead of
 * positions makes the camera swing around the room without a sudden spin.
 */
export function mixOrbits(a: Orbit, b: Orbit, k: number): Orbit {
  const mix = (p: number, q: number) => p + (q - p) * k
  return {
    target: [
      mix(a.target[0], b.target[0]),
      mix(a.target[1], b.target[1]),
      mix(a.target[2], b.target[2]),
    ],
    yaw: mix(a.yaw, b.yaw),
    pitch: mix(a.pitch, b.pitch),
    distance: mix(a.distance, b.distance),
    zoom: mix(a.zoom, b.zoom),
    offsetX: mix(a.offsetX, b.offsetX),
    offsetY: mix(a.offsetY, b.offsetY),
  }
}

export const subtract = (a: Vec3, b: Vec3): Vec3 => [
  a[0] - b[0],
  a[1] - b[1],
  a[2] - b[2],
]
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const normalize = (a: Vec3): Vec3 => {
  const length = Math.sqrt(dot(a, a)) || 1
  return [a[0] / length, a[1] / length, a[2] / length]
}

/** Turns room positions (metres) into canvas positions (pixels). */
export function createProjector(camera: Camera, width: number, height: number) {
  // Three directions seen from the camera: forward, right and up.
  const forward = normalize(subtract(camera.target, camera.eye))
  const right = normalize(cross([0, 0, 1], forward))
  const up = cross(forward, right)
  const scale = camera.zoom * Math.min(height, width / 1.4)
  const centreX = width / 2 + (camera.offsetX ?? 0)
  const centreY = height / 2 + (camera.offsetY ?? 0)

  /** Position from the camera's side: right, up and distance ahead. */
  const toView = (point: Vec3): Vec3 => {
    const d = subtract(point, camera.eye)
    return [dot(d, right), dot(d, up), dot(d, forward)]
  }
  /** Far things get smaller: divide by the distance. */
  const toScreen = ([x, y, depth]: Vec3): [number, number] => [
    centreX + (x * scale) / depth,
    centreY - (y * scale) / depth,
  ]
  return { toView, toScreen }
}
