import { containsPoint, type Point, type Size } from './geometry'
import { piecesOf, type Layout, type Piece } from './layout'
import { ZONE_LABEL_HEIGHT } from './overlay'
import { toFloor, type PlanView } from './view'

const area = (piece: Piece) => piece.value.width * piece.value.height

/**
 * The piece under the pointer. The smallest one wins, so a table under an
 * umbrella can be picked. An area is only picked by its edge or its name,
 * because it often covers the whole floor. Once selected, it can be dragged
 * from anywhere inside.
 */
export function pieceAt(
  layout: Layout,
  view: PlanView,
  canvas: Size,
  pointer: Point,
  selected: readonly string[],
): Piece | null {
  const point = toFloor(view, canvas, pointer)
  const margin = 6 / view.scale
  const hits = piecesOf(layout).filter((piece) => {
    if (!containsPoint(piece.value, point, margin)) return false
    if (piece.type !== 'zone' || selected.includes(piece.value.id)) return true
    const zone = piece.value
    const isOnEdge = !containsPoint(zone, point, -margin)
    const labelWidth = (zone.name.length * 8 + 16) / view.scale
    const isOnName =
      point.x <= zone.x + labelWidth && point.y <= zone.y + ZONE_LABEL_HEIGHT / view.scale
    return isOnEdge || isOnName
  })
  const rank = (piece: Piece) => (piece.type === 'zone' ? 1 : 0)
  hits.sort((a, b) => rank(a) - rank(b) || area(a) - area(b))
  return hits[0] ?? null
}
