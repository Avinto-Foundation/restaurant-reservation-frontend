import type { Zone, ZoneKind } from '../api/types'
import { GRID, centreOf, cornersOf, rotatePoint, type Box, type Handle, type Point, type Size } from './geometry'
import { ZONE_NAMES, type Layout, type Piece } from './layout'
import { toScreen, type PlanView } from './view'

// The flat drawing on top of the plan: areas, grid, handles and colours.

const INK = '#3b3e1f'
const HANDLE = 8
const ROTATE_GAP = 30

export const ZONE_COLORS: Record<ZoneKind, string> = {
  indoor: '#f9db7a',
  balcony: '#a3a68a',
  riverside: '#5b9dbb',
  oceanside: '#a9d3e6',
  window: '#f4a9be',
  stage: '#5b9dbb',
  terrace: '#7fa35a',
  bar: '#d9a86c',
  other: '#9a9c84',
}

export interface Drawing {
  context: CanvasRenderingContext2D
  view: PlanView
  canvas: Size
}

const at = ({ view, canvas }: Drawing, p: Point) => toScreen(view, canvas, p)

function outline(d: Drawing, points: Point[]) {
  d.context.beginPath()
  for (const point of points) {
    const p = at(d, point)
    d.context.lineTo(p.x, p.y)
  }
  d.context.closePath()
}

export function drawZone(d: Drawing, zone: Zone) {
  const { context } = d
  outline(d, cornersOf(zone))
  context.globalAlpha = 0.22
  context.fillStyle = ZONE_COLORS[zone.kind]
  context.fill()
  context.globalAlpha = 1
  context.setLineDash([8, 6])
  context.lineWidth = 2
  context.strokeStyle = INK
  context.stroke()
  context.setLineDash([])

  const corner = at(d, zone)
  const text = zone.name || ZONE_NAMES[zone.kind]
  context.font = '700 14px Mali, sans-serif'
  const width = context.measureText(text).width + 16
  context.fillStyle = '#fffef8'
  context.beginPath()
  context.roundRect(corner.x, corner.y, width, ZONE_LABEL_HEIGHT, [0, 0, 10, 0])
  context.fill()
  context.lineWidth = 1.5
  context.stroke()
  context.fillStyle = INK
  context.textAlign = 'left'
  context.textBaseline = 'middle'
  context.fillText(text, corner.x + 8, corner.y + ZONE_LABEL_HEIGHT / 2 + 1)
}

export const ZONE_LABEL_HEIGHT = 24

export function drawGrid(d: Drawing, floor: Size) {
  const { context } = d
  context.beginPath()
  for (let x = 0; x <= floor.width + 1e-6; x += GRID) {
    const a = at(d, { x, y: 0 })
    const b = at(d, { x, y: floor.height })
    context.moveTo(a.x, a.y)
    context.lineTo(b.x, b.y)
  }
  for (let y = 0; y <= floor.height + 1e-6; y += GRID) {
    const a = at(d, { x: 0, y })
    const b = at(d, { x: floor.width, y })
    context.moveTo(a.x, a.y)
    context.lineTo(b.x, b.y)
  }
  context.lineWidth = 1
  context.strokeStyle = 'rgba(59,62,31,.2)'
  context.stroke()
}

export function drawTableNumbers(d: Drawing, layout: Layout) {
  const { context } = d
  context.font = '700 14px Mali, sans-serif'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  for (const table of layout.tables) {
    const p = at(d, centreOf(table))
    const text = String(table.number)
    const width = Math.max(26, context.measureText(text).width + 14)
    context.beginPath()
    context.roundRect(p.x - width / 2, p.y - 13, width, 26, 13)
    context.fillStyle = '#fffef8'
    context.fill()
    context.lineWidth = 2
    context.strokeStyle = INK
    context.stroke()
    context.fillStyle = INK
    context.fillText(text, p.x, p.y + 1)
  }
}

/** Green: you can put it here. Red: outside the floor. */
export function drawSpot(d: Drawing, box: Box, isAllowed: boolean) {
  const { context } = d
  outline(d, cornersOf(box))
  context.fillStyle = isAllowed ? 'rgba(127,163,90,.4)' : 'rgba(217,87,59,.45)'
  context.fill()
  context.lineWidth = 3
  context.strokeStyle = isAllowed ? '#567a38' : '#a5301a'
  // Dashes too, so that nobody has to rely on the colour.
  context.setLineDash(isAllowed ? [] : [6, 5])
  context.stroke()
  context.setLineDash([])
}

export function drawSelection(d: Drawing, box: Box) {
  outline(d, cornersOf(box))
  d.context.lineWidth = 3
  d.context.strokeStyle = INK
  d.context.stroke()
}

/** A red "!" on a piece that the server refused. */
export function drawProblem(d: Drawing, box: Box) {
  const { context } = d
  const p = at(d, cornersOf(box)[1])
  context.beginPath()
  context.arc(p.x, p.y, 11, 0, Math.PI * 2)
  context.fillStyle = '#a5301a'
  context.fill()
  context.lineWidth = 2
  context.strokeStyle = '#fffef8'
  context.stroke()
  context.fillStyle = '#fffef8'
  context.font = '700 15px Nunito, sans-serif'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillText('!', p.x, p.y + 1)
}

export type HandleHit = { type: 'resize'; handle: Handle } | { type: 'rotate' }

const CORNERS: Handle[] = [{ x: -1, y: -1 }, { x: 1, y: -1 }, { x: 1, y: 1 }, { x: -1, y: 1 }]
const EDGES: Handle[] = [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }]

/** Round and square tables stay round and square. */
export const keepsSquare = (piece: Piece) =>
  piece.type === 'table' && piece.value.shape !== 'rectangle'

/** Where the handles of the selected piece are on the screen. */
function handlesOf(piece: Piece, view: PlanView, canvas: Size): { hit: HandleHit; at: Point }[] {
  const box: Box = piece.value
  const angle = box.rotation ?? 0
  const c = toScreen(view, canvas, centreOf(box))
  const halfW = (box.width * view.scale) / 2
  const halfH = (box.height * view.scale) / 2
  const place = (x: number, y: number) => {
    const p = rotatePoint({ x, y }, angle)
    return { x: c.x + p.x, y: c.y + p.y }
  }
  // Thin things such as walls have no room for corner handles.
  const isThin = Math.min(halfW, halfH) < 12
  const longEdges = EDGES.filter((h) => (halfW >= halfH ? h.x !== 0 : h.y !== 0))
  const sides = isThin && !keepsSquare(piece) ? longEdges : keepsSquare(piece) ? CORNERS : [...EDGES, ...CORNERS]
  const handles: { hit: HandleHit; at: Point }[] = sides.map((handle) => ({
    hit: { type: 'resize', handle },
    at: place(handle.x * halfW, handle.y * halfH),
  }))
  if (piece.type !== 'zone') {
    handles.push({ hit: { type: 'rotate' }, at: place(0, -halfH - ROTATE_GAP) })
  }
  return handles
}

export function drawHandles(d: Drawing, piece: Piece) {
  const { context } = d
  for (const { hit, at: p } of handlesOf(piece, d.view, d.canvas)) {
    context.beginPath()
    if (hit.type === 'rotate') context.arc(p.x, p.y, 11, 0, Math.PI * 2)
    else context.roundRect(p.x - HANDLE, p.y - HANDLE, HANDLE * 2, HANDLE * 2, 4)
    context.fillStyle = hit.type === 'rotate' ? '#f4a9be' : '#f9db7a'
    context.fill()
    context.lineWidth = 2
    context.strokeStyle = INK
    context.stroke()
  }
}

export function handleAt(piece: Piece, view: PlanView, canvas: Size, pointer: Point): HandleHit | null {
  // The last ones are drawn on top, so look at them first.
  const found = handlesOf(piece, view, canvas).findLast(
    ({ at: p }) => Math.hypot(p.x - pointer.x, p.y - pointer.y) <= HANDLE * 1.7,
  )
  return found?.hit ?? null
}
