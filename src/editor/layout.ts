import type { FloorItem, FloorTable, ItemKind, Zone, ZoneKind } from '../api/types'
import { findZone } from './geometry'

/** Everything on one floor: what undo remembers and what "Save" sends. */
export interface Layout {
  zones: Zone[]
  tables: FloorTable[]
  items: FloorItem[]
}

/** One thing on the floor, together with what sort of thing it is. */
export type Piece =
  | { type: 'zone'; value: Zone }
  | { type: 'table'; value: FloorTable }
  | { type: 'item'; value: FloorItem }

export type AnyPiece = Zone | FloorTable | FloorItem

/** The server's limits. */
export const LIMITS = {
  floors: 5,
  objects: 300,
  tableNumber: 9999,
  guests: 20,
  features: 8,
  featureLength: 30,
  photos: 3,
}

export const ITEM_NAMES: Record<ItemKind, string> = {
  chair: 'Chair',
  plant: 'Plant',
  window: 'Window',
  washroom: 'Washroom',
  counter: 'Counter',
  stage: 'Stage',
  wall: 'Wall',
  door: 'Door',
  sofa: 'Sofa',
  umbrella: 'Umbrella',
  entrance: 'Entrance',
}

export const ZONE_NAMES: Record<ZoneKind, string> = {
  indoor: 'Indoor',
  balcony: 'Balcony',
  riverside: 'Riverside',
  oceanside: 'Oceanside',
  window: 'Window',
  stage: 'Stage',
  terrace: 'Terrace',
  bar: 'Bar',
  other: 'Other',
}

export const piecesOf = (layout: Layout): Piece[] => [
  ...layout.tables.map((value) => ({ type: 'table' as const, value })),
  ...layout.items.map((value) => ({ type: 'item' as const, value })),
  ...layout.zones.map((value) => ({ type: 'zone' as const, value })),
]

export const findPiece = (layout: Layout, id: string) =>
  piecesOf(layout).find((piece) => piece.value.id === id)

export function pieceName(piece: Piece): string {
  if (piece.type === 'table') return `Table ${piece.value.number}`
  if (piece.type === 'zone') return `${piece.value.name} area`
  return piece.value.label || ITEM_NAMES[piece.value.kind]
}

/** Change some pieces and leave the others as they are. */
export function changePieces(
  layout: Layout,
  ids: readonly string[],
  change: <T extends AnyPiece>(piece: T) => T,
): Layout {
  const wanted = new Set(ids)
  const apply = <T extends AnyPiece>(list: T[]) =>
    list.some((p) => wanted.has(p.id)) ? list.map((p) => (wanted.has(p.id) ? change(p) : p)) : list
  return {
    zones: apply(layout.zones),
    tables: apply(layout.tables),
    items: apply(layout.items),
  }
}

export function updateTable(layout: Layout, id: string, change: Partial<FloorTable>): Layout {
  return { ...layout, tables: layout.tables.map((t) => (t.id === id ? { ...t, ...change } : t)) }
}

export function updateItem(layout: Layout, id: string, change: Partial<FloorItem>): Layout {
  return { ...layout, items: layout.items.map((i) => (i.id === id ? { ...i, ...change } : i)) }
}

export function updateZone(layout: Layout, id: string, change: Partial<Zone>): Layout {
  return { ...layout, zones: layout.zones.map((z) => (z.id === id ? { ...z, ...change } : z)) }
}

/** Keep only some pieces, or everything except them. */
export function filterPieces(layout: Layout, keep: (id: string) => boolean): Layout {
  return {
    zones: layout.zones.filter((p) => keep(p.id)),
    tables: layout.tables.filter((p) => keep(p.id)),
    items: layout.items.filter((p) => keep(p.id)),
  }
}

export const joinLayouts = (a: Layout, b: Layout): Layout => ({
  zones: [...a.zones, ...b.zones],
  tables: [...a.tables, ...b.tables],
  items: [...a.items, ...b.items],
})

export const countPieces = (layout: Layout) =>
  layout.zones.length + layout.tables.length + layout.items.length

/** Fill in each table's area now, without waiting for the server's answer. */
export function withZones(layout: Layout): Layout {
  return {
    ...layout,
    tables: layout.tables.map((table) => {
      const zone = findZone(table, layout.zones)?.id ?? null
      return zone === table.zone ? table : { ...table, zone }
    }),
  }
}
