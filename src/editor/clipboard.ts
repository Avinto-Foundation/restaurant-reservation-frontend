import { moveBox, pushInside, type Point, type Size } from './geometry'
import { changePieces, filterPieces, piecesOf, type Layout } from './layout'

/** The lowest table number that nobody uses yet. */
export function nextFreeNumber(used: ReadonlySet<number>): number {
  let number = 1
  while (used.has(number)) number++
  return number
}

export function copyPieces(layout: Layout, ids: readonly string[]): Layout {
  return filterPieces(layout, (id) => ids.includes(id))
}

/**
 * Make new pieces from copied ones: new ids, new table numbers, no photos.
 * They are moved by `offset`, and pushed back if that is outside the floor.
 * null means that they do not fit on this floor.
 */
export function makeCopies(
  copied: Layout,
  floor: Size,
  usedNumbers: ReadonlySet<number>,
  offset: Point,
  newId: () => string = () => crypto.randomUUID(),
): Layout | null {
  const ids = piecesOf(copied).map((p) => p.value.id)
  const shifted = changePieces(copied, ids, (p) => moveBox(p, offset.x, offset.y))
  const push = pushInside(piecesOf(shifted).map((p) => p.value), floor)
  if (!push) return null
  const placed = changePieces(shifted, ids, (p) => moveBox(p, push.x, push.y))

  const used = new Set(usedNumbers)
  return {
    zones: placed.zones.map((zone) => ({ ...zone, id: newId() })),
    items: placed.items.map((item) => ({ ...item, id: newId() })),
    tables: placed.tables.map((table) => {
      const number = nextFreeNumber(used)
      used.add(number)
      return { ...table, id: newId(), number, zone: null, photos: [] }
    }),
  }
}
