import type { ItemKind, TableShape } from '../api/types'
import type { Camera } from '../room/camera'
import { nextFreeNumber } from './clipboard'
import { GRID, centreOf, moveBox, pushInside, snapMove, type Point, type Size } from './geometry'
import { changePieces, piecesOf, type Layout } from './layout'

export type CatalogKey = TableShape | ItemKind | 'area'

export interface CatalogEntry {
  key: CatalogKey
  name: string
  width: number
  height: number
  /** How to photograph it for the tray: height of its middle, and zoom. */
  look: [middle: number, zoom: number]
}

/** The furniture tray, in order. Sizes are in metres. */
export const CATALOG: CatalogEntry[] = [
  { key: 'round', name: 'Round table', width: 1.3, height: 1.3, look: [0.5, 2.6] },
  { key: 'square', name: 'Square table', width: 0.8, height: 0.8, look: [0.5, 3.1] },
  { key: 'rectangle', name: 'Long table', width: 1.5, height: 0.9, look: [0.5, 2.5] },
  { key: 'chair', name: 'Chair', width: 0.5, height: 0.5, look: [0.5, 5] },
  { key: 'sofa', name: 'Sofa', width: 2, height: 0.8, look: [0.4, 2.6] },
  { key: 'plant', name: 'Plant', width: 0.8, height: 0.8, look: [0.65, 4] },
  { key: 'window', name: 'Window', width: 2.5, height: 0.2, look: [0.85, 2] },
  { key: 'door', name: 'Door', width: 1, height: 0.2, look: [1, 2.2] },
  { key: 'wall', name: 'Wall', width: 3, height: 0.2, look: [0.5, 1.8] },
  { key: 'counter', name: 'Counter', width: 3, height: 1, look: [0.5, 1.6] },
  { key: 'stage', name: 'Stage', width: 3.5, height: 2.5, look: [0.6, 1.25] },
  { key: 'washroom', name: 'Washroom', width: 2.5, height: 2, look: [1, 1.35] },
  { key: 'umbrella', name: 'Umbrella', width: 2.5, height: 2.5, look: [1.5, 1.8] },
  { key: 'entrance', name: 'Entrance', width: 1.5, height: 1, look: [0, 3] },
  { key: 'area', name: 'Area', width: 4, height: 3, look: [0, 1] },
]

/** Tray pictures are made here, away from the back wall. */
export const TRAY_SPOT: Point = { x: 0, y: 10 }

export const trayCamera = ({ look: [middle, zoom] }: CatalogEntry): Camera => ({
  eye: [TRAY_SPOT.x + 2.4, TRAY_SPOT.y + 4.2, 3.4],
  target: [TRAY_SPOT.x, TRAY_SPOT.y, middle],
  zoom,
})

/** One new piece with its centre at a point. It has its own id. */
export function createPiece(
  { key, width, height }: CatalogEntry,
  at: Point,
  usedNumbers: ReadonlySet<number>,
): Layout {
  const box = { id: crypto.randomUUID(), x: at.x - width / 2, y: at.y - height / 2, width, height }
  const empty: Layout = { zones: [], tables: [], items: [] }
  if (key === 'area') return { ...empty, zones: [{ ...box, name: 'Indoor', kind: 'indoor' }] }
  if (key === 'round' || key === 'square' || key === 'rectangle') {
    const isSmall = key === 'square'
    return {
      ...empty,
      tables: [
        {
          ...box,
          zone: null,
          number: nextFreeNumber(usedNumbers),
          shape: key,
          min_guests: isSmall ? 1 : 2,
          max_guests: isSmall ? 2 : 4,
          features: [],
          is_joinable: false,
          rotation: 0,
          is_premium: false,
          deposit: null,
          photos: [],
        },
      ],
    }
  }
  return { ...empty, items: [{ ...box, kind: key, label: '', rotation: 0 }] }
}

/** Put a new piece in the middle, or next to what is already there. */
export function placeInMiddle(piece: Layout, layout: Layout, floor: Size): Layout | null {
  const ids = piecesOf(piece).map((p) => p.value.id)
  const start = piecesOf(piece)[0].value
  const snap = snapMove([start], 0, 0, floor)
  const box = moveBox(start, snap.x, snap.y)
  const taken = piecesOf(layout).map((p) => centreOf(p.value))
  const middle = centreOf(box)
  let shift = 0
  const isTaken = () =>
    taken.some((t) => Math.hypot(t.x - middle.x - shift, t.y - middle.y - shift) < 0.1)
  while (isTaken() && shift < Math.min(floor.width, floor.height) / 2) shift += GRID

  const push = pushInside([moveBox(box, shift, shift)], floor)
  if (!push) return null
  return changePieces(piece, ids, (p) =>
    moveBox(p, snap.x + shift + push.x, snap.y + shift + push.y),
  )
}
