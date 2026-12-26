import type { Face, Scene } from './builder'
import {
  createProjector,
  cross,
  dot,
  normalize,
  subtract,
  type Camera,
  type Vec3,
} from './camera'

interface Polygon {
  points: [number, number][]
  fill: string
  outline: boolean
  isShadow: boolean
  distance: number
}

const LIGHT = normalize([-0.4, 0.55, 0.85])
/** Anything closer to the eye than this (in metres) is cut away. */
const NEAR = 0.12

/** Make a #rrggbb colour lighter or darker. */
function shade(hex: string, amount: number) {
  const n = parseInt(hex.slice(1), 16)
  const part = (v: number) => Math.max(0, Math.min(255, Math.round(v * amount)))
  return `rgb(${part(n >> 16)},${part((n >> 8) & 255)},${part(n & 255)})`
}

/** Cut off the part of a polygon that is behind the camera. */
function clipNear(points: Vec3[]): Vec3[] {
  const out: Vec3[] = []
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length]
    if (a[2] > NEAR) out.push(a)
    if (a[2] > NEAR !== b[2] > NEAR) {
      const t = (NEAR - a[2]) / (b[2] - a[2])
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR])
    }
  })
  return out
}

function middleOf(points: Vec3[]): Vec3 {
  const sum = [0, 0, 0]
  for (const p of points) {
    sum[0] += p[0]
    sum[1] += p[1]
    sum[2] += p[2]
  }
  return [sum[0] / points.length, sum[1] / points.length, sum[2] / points.length]
}

function toPolygon(
  face: Face,
  camera: Camera,
  { toView, toScreen }: ReturnType<typeof createProjector>,
): Polygon | null {
  const [a, b, c] = face.points
  const middle = middleOf(face.points)
  const toEye = subtract(camera.eye, middle)
  let normal = normalize(cross(subtract(b, a), subtract(c, a)))
  const flip = () => {
    normal = [-normal[0], -normal[1], -normal[2]]
  }

  if (face.centre) {
    // Point the face outwards, then skip it if we would see its back.
    if (dot(normal, subtract(middle, face.centre)) < 0) flip()
    if (dot(normal, toEye) <= 0) return null
  } else if (dot(normal, toEye) < 0) flip()

  const visible = clipNear(face.points.map(toView))
  if (visible.length < 3) return null

  return {
    points: visible.map(toScreen),
    // Faces turned to the light are brighter.
    fill: face.isShadow
      ? face.color
      : shade(face.color, 0.8 + 0.24 * Math.max(0, dot(normal, LIGHT))),
    outline: face.outline,
    isShadow: face.isShadow ?? false,
    distance: Math.hypot(...toEye),
  }
}

/**
 * "Painter's algorithm": paint far things first, so near things cover them.
 * Layers keep big flat things, such as the floor, always at the back.
 */
export function toPolygons(
  scene: Scene,
  camera: Camera,
  width: number,
  height: number,
): Polygon[] {
  const projector = createProjector(camera, width, height)
  const sorted = scene
    .map((object) => ({
      object,
      distance: Math.hypot(object.x - camera.eye[0], object.y - camera.eye[1]),
    }))
    // Array.sort keeps the build order when two distances are the same.
    .sort((p, q) => {
      const gap = q.distance - p.distance
      return p.object.layer - q.object.layer || (Math.abs(gap) > 1e-6 ? gap : 0)
    })

  return sorted.flatMap(({ object, distance }) => {
    // From a seat, furniture right at our face would block the view.
    const isAtFace = object.layer === 2 && distance < 0.95 && camera.eye[2] < 2.4
    if (isAtFace && (distance < 0.5 || !object.onTop)) return []

    const polygons = object.faces
      .map((face) => toPolygon(face, camera, projector))
      .filter((p) => p !== null)
    if (object.layer >= 2) polygons.sort((p, q) => q.distance - p.distance)
    return polygons
  })
}

/** Paint a scene. Width and height are CSS pixels. */
export function drawScene(
  canvas: HTMLCanvasElement,
  scene: Scene,
  camera: Camera,
  width: number,
  height: number,
) {
  const context = canvas.getContext('2d')
  if (!context || !width || !height) return

  // Sharp on high-density screens, but never more than 2x, to stay fast.
  const density = Math.min(2, window.devicePixelRatio || 1)
  canvas.width = Math.round(width * density)
  canvas.height = Math.round(height * density)
  context.setTransform(density, 0, 0, density, 0, 0)
  context.lineJoin = 'round'

  for (const polygon of toPolygons(scene, camera, width, height)) {
    context.beginPath()
    for (const [x, y] of polygon.points) context.lineTo(x, y)
    context.closePath()
    context.fillStyle = polygon.fill
    context.fill()
    if (polygon.isShadow) continue
    // A thin line in the same colour hides the gaps between tiles.
    context.strokeStyle = polygon.outline ? 'rgba(59,62,31,.55)' : polygon.fill
    context.lineWidth = polygon.outline ? 0.9 : 0.6
    context.stroke()
  }
}
