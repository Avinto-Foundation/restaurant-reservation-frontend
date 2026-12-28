import type { BookableTable, TableAnswer } from '../api/bookings'
import type { FloorLayout, FloorTable, Zone, ZoneKind } from '../api/types'
import type { StickerName } from '../components/pixelArt'
import type { TableState } from '../room/scene'
import { formatMoney, formatSeats, hasDeposit } from './visit'

/** What we show for a table. "unknown" while the server does not answer. */
export type ShownState = 'available' | 'selected' | 'held' | 'booked' | 'unsuitable' | 'unknown'

/** Everything about one table, from the floor plan and from the server's news. */
export interface TableInfo {
  table: FloorTable
  floor: FloorLayout
  zone: Zone | undefined
  state: ShownState
  /** Money as text. */
  deposit: string
  /** Fits the chosen area and feature. */
  matches: boolean
}

export interface Filters {
  area: ZoneKind | null
  feature: string | null
}

export const STATE_STICKERS: Record<Exclude<ShownState, 'unknown'>, StickerName> = {
  available: 'free',
  selected: 'star',
  held: 'held',
  booked: 'booked',
  unsuitable: 'small',
}

export const ROOM_STATES: Record<ShownState, TableState> = {
  available: 'available',
  selected: 'available',
  held: 'held',
  booked: 'booked',
  unsuitable: 'small',
  unknown: 'available',
}

export const AREAS: Record<ZoneKind, { name: string; sticker: StickerName }> = {
  window: { name: 'Window', sticker: 'window' },
  stage: { name: 'Stage', sticker: 'mic' },
  terrace: { name: 'Terrace', sticker: 'umbrella' },
  balcony: { name: 'Balcony', sticker: 'plant' },
  riverside: { name: 'Riverside', sticker: 'plant' },
  oceanside: { name: 'Oceanside', sticker: 'umbrella' },
  bar: { name: 'Bar', sticker: 'cup' },
  indoor: { name: 'Indoor', sticker: 'cup' },
  other: { name: 'Other', sticker: 'cup' },
}

export function stateName(info: TableInfo, partySize: number): string {
  switch (info.state) {
    case 'available':
      return 'Free'
    case 'selected':
      return 'Your pick'
    case 'held':
      return 'On hold'
    case 'booked':
      return 'Booked'
    case 'unsuitable':
      return partySize > info.table.max_guests ? 'Too small' : 'Too big'
    case 'unknown':
      return 'Not known right now'
  }
}

export const depositText = (deposit: string, currency: string) =>
  hasDeposit(deposit) ? `${formatMoney(deposit, currency)} deposit` : 'No deposit'

/** "Table 5, Free, 2 to 5 guests, Main room, No deposit" */
export const spokenTable = (info: TableInfo, partySize: number, currency: string) =>
  [
    `Table ${info.table.number}`,
    stateName(info, partySize),
    formatSeats(info.table),
    info.zone?.name,
    depositText(info.deposit, currency),
  ]
    .filter(Boolean)
    .join(', ')

/** Join the floor plan with the news about the tables. */
export function describeTables(
  floors: FloorLayout[],
  news: (BookableTable & { state: TableAnswer })[] | null,
  { area, feature }: Filters,
  selectedId: string | null,
  defaultDeposit: string,
): TableInfo[] {
  const byId = new Map(news?.map((table) => [table.id, table]))
  return floors.flatMap((floor) =>
    [...floor.tables]
      .sort((a, b) => a.number - b.number)
      .map((table) => {
        const zone = floor.zones.find(({ id }) => id === table.zone)
        const known = byId.get(table.id)
        return {
          table,
          floor,
          zone,
          state: table.id === selectedId ? 'selected' : (known?.state ?? 'unknown'),
          deposit: known?.deposit ?? table.deposit ?? defaultDeposit,
          matches:
            (!area || zone?.kind === area) && (!feature || table.features.includes(feature)),
        }
      }),
  )
}
