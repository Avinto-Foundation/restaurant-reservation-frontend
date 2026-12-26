import type { FloorItem, FloorTable, TableShape, Zone } from '../api/types'
import type { RoomFloor, TableState } from './scene'

// The example room from design/room.js, written in the API's format:
// metres, with x and y as the top-left corner.

const SIZES: Record<TableShape, [number, number]> = {
  round: [1.28, 1.28],
  square: [0.8, 0.8],
  rectangle: [1.5, 0.85],
}

const zones: Zone[] = [
  { id: 'indoor', name: 'Indoor', kind: 'indoor', x: 0, y: 0, width: 14, height: 9 },
  { id: 'window', name: 'Window', kind: 'window', x: 2.4, y: 0, width: 6.6, height: 2.6 },
  { id: 'stage', name: 'Stage', kind: 'stage', x: 9.8, y: 0, width: 4.2, height: 9 },
  { id: 'terrace', name: 'Terrace', kind: 'terrace', x: 0, y: 9, width: 14, height: 4 },
]

/** cx and cy are the centre of the table, as in the design. */
function table(
  number: number,
  cx: number,
  cy: number,
  shape: TableShape,
  zone: string,
  feature: string,
  deposit = 0,
): FloorTable {
  const [width, height] = SIZES[shape]
  const isSmall = shape === 'square'
  return {
    id: `table-${number}`,
    number,
    shape,
    zone,
    x: cx - width / 2,
    y: cy - height / 2,
    width,
    height,
    rotation: 0,
    min_guests: isSmall ? 1 : 2,
    max_guests: isSmall ? 2 : 4,
    features: [feature],
    is_joinable: false,
    is_premium: deposit > 0,
    deposit: deposit ? deposit.toFixed(2) : null,
    photos: [],
  }
}

function item(
  id: string,
  kind: FloorItem['kind'],
  x: number,
  y: number,
  width: number,
  height: number,
): FloorItem {
  return { id, kind, label: '', x, y, width, height, rotation: 0 }
}

/** Centre and size of each plant. */
const plants = [
  [9.6, 0.7, 1],
  [13.4, 3.4, 1.2],
  [2.9, 0.8, 0.9],
  [0.6, 8.5, 1],
  [0.6, 9.7, 1.1],
  [13.4, 9.7, 1.1],
  [4.7, 12.5, 0.8],
  [9.3, 12.5, 0.8],
].map(([cx, cy, size], i) => {
  const w = size * 0.8
  return item(`plant-${i}`, 'plant', cx - w / 2, cy - w / 2, w, w)
})

export const sampleFloor: RoomFloor = {
  width: 14,
  height: 13,
  zones,
  tables: [
    table(1, 4.2, 1.55, 'rectangle', 'window', 'Sofa seat, garden view', 500),
    table(2, 7.4, 1.55, 'rectangle', 'window', 'Sofa seat, garden view', 500),
    table(3, 4.4, 4.4, 'round', 'indoor', 'Near the counter'),
    table(4, 7.4, 4.3, 'round', 'indoor', 'Middle of the room'),
    table(5, 10.6, 4.7, 'round', 'stage', 'Front row, live music', 800),
    table(6, 5.6, 7.2, 'square', 'indoor', 'Quiet corner for two'),
    table(7, 9, 7.2, 'round', 'indoor', 'Stage view'),
    table(8, 12.5, 7.2, 'round', 'stage', 'Stage view', 800),
    table(9, 2.6, 11.1, 'round', 'terrace', 'Open air'),
    table(10, 7, 11.2, 'round', 'terrace', 'Under the umbrella'),
    table(11, 11.4, 11.1, 'round', 'terrace', 'Open air'),
  ],
  items: [
    item('window-1', 'window', 2.95, 0, 2.5, 0.1),
    item('window-2', 'window', 6.15, 0, 2.5, 0.1),
    item('stage', 'stage', 10.4, 0.1, 3.6, 2.3),
    item('washroom', 'washroom', 0, 0, 2.3, 2.1),
    item('counter', 'counter', 0.35, 3.5, 0.85, 4),
    item('sofa-1', 'sofa', 3.05, 0.08, 2.3, 0.75),
    item('sofa-2', 'sofa', 6.25, 0.08, 2.3, 0.75),
    item('umbrella', 'umbrella', 5.65, 9.85, 2.7, 2.7),
    ...plants,
  ],
}

export const sampleTableStates: Record<string, TableState> = {
  'table-2': 'booked',
  'table-4': 'held',
  'table-6': 'small',
  'table-8': 'booked',
  'table-11': 'blocked',
}
