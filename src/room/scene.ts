import type { FloorItem, FloorLayout, FloorTable, ZoneKind } from '../api/types'
import { SceneBuilder, type Scene } from './builder'
import type { Vec3 } from './camera'

/** The part of an API floor that is needed to draw it. */
export type RoomFloor = Pick<
  FloorLayout,
  'width' | 'height' | 'zones' | 'tables' | 'items'
>

export type TableState = 'available' | 'held' | 'booked' | 'blocked' | 'small'

export interface RoomOptions {
  /** State of each table by table id. A missing table is available. */
  tableStates?: Record<string, TableState>
  /** Tablecloth colour for the indoor tables. */
  themeColor?: string
  /** false draws only the furniture, without floor and walls. */
  shell?: boolean
}

const C = {
  ink: '#3b3e1f',
  olive: '#6b6f3a',
  sage: '#dfe6cc',
  white: '#fffef8',
  pink: '#f4a9be',
  rose: '#d9628a',
  butter: '#f9db7a',
  sky: '#a9d3e6',
  deep: '#5b9dbb',
  leaf: '#7fa35a',
  leafLight: '#93b56a',
  wood: '#d9a86c',
  woodLight: '#edc791',
  tomato: '#d9573b',
  blush: '#fbdde5',
  tile: '#fbe9ae',
  grass: '#c5d6a5',
  grassDark: '#b9cc97',
}

export const WALL_HEIGHT = 3
const OUTDOOR: ZoneKind[] = ['terrace', 'balcony', 'riverside', 'oceanside']

const radians = (degrees: number) => (degrees * Math.PI) / 180

/**
 * The API gives the top-left corner before rotation. Drawing is easier from
 * the centre, and the centre is also the point an object turns around.
 */
const centreOf = (box: { x: number; y: number; width: number; height: number }) => ({
  x: box.x + box.width / 2,
  y: box.y + box.height / 2,
})

/** Half circle hanging down, for bunting and awnings. */
function scallop(x: number, width: number, y: number, z: number, drop: number): Vec3[] {
  return Array.from({ length: 7 }, (_, i) => {
    const a = (i / 6) * Math.PI
    return [
      x + width / 2 + (width / 2) * Math.cos(a),
      y,
      z - drop * Math.sin(a),
    ] as const
  })
}

/* ---------- Furniture ---------- */

/** The back of the chair is on the +y side. */
function chair(b: SceneBuilder, x: number, y: number, angle: number, color: string) {
  b.at(x, y, angle, () =>
    b.object(0, 0, 2, () => {
      for (const legX of [-0.19, 0.15]) {
        for (const legY of [-0.19, 0.15]) {
          b.box(legX, legY, 0, 0.04, 0.04, 0.42, C.ink)
        }
      }
      b.box(-0.23, -0.23, 0.42, 0.46, 0.46, 0.07, color)
      b.box(-0.23, 0.19, 0.49, 0.46, 0.05, 0.42, color)
    }),
  )
}

function tableColors(kind: ZoneKind | undefined, themeColor?: string) {
  if (kind && OUTDOOR.includes(kind)) return { cloth: C.white, seat: C.leaf }
  if (kind === 'window') return { cloth: themeColor ?? C.pink, seat: C.leaf }
  if (kind === 'stage' || kind === 'bar') {
    return { cloth: themeColor ?? C.sky, seat: C.deep }
  }
  return { cloth: themeColor ?? C.butter, seat: C.rose }
}

/** Is there a sofa on the back side of this table? Then no chairs go there. */
function hasSofaBehind(x: number, y: number, angle: number, width: number, items: FloorItem[]) {
  return items.some((item) => {
    if (item.kind !== 'sofa') return false
    const sofa = centreOf(item)
    const dx = sofa.x - x
    const dy = sofa.y - y
    const along = dx * Math.cos(angle) + dy * Math.sin(angle)
    const across = -dx * Math.sin(angle) + dy * Math.cos(angle)
    return Math.abs(along) < width / 2 && across < 0 && across > -1.4
  })
}

function table(
  b: SceneBuilder,
  t: FloorTable,
  state: TableState,
  colors: { cloth: string; seat: string },
  items: FloorItem[],
) {
  const { x, y } = centreOf(t)
  const guests = t.max_guests
  // A tall rectangle is a wide one, turned by a quarter.
  const isTall = t.shape === 'rectangle' && t.height > t.width
  const width = isTall ? t.height : t.width
  const depth = isTall ? t.width : t.height
  const angle = radians(t.rotation) + (isTall ? Math.PI / 2 : 0)
  const isRound = t.shape === 'round'
  const radius = Math.min(width, depth) / 2
  const plates: [number, number][] = []

  b.at(x, y, angle, () => {
    b.object(0, 0, 1.5, () => b.shadow(0, 0, isRound ? radius + 0.41 : width * 0.75))

    if (t.shape === 'rectangle') {
      const front = Math.ceil(guests / 2)
      const sofa = hasSofaBehind(x, y, angle, width, items)
      for (const [count, side] of [[front, 1], [guests - front, -1]]) {
        for (let i = 0; i < count; i++) {
          const along = (i - (count - 1) / 2) * (width / count) * 0.96
          plates.push([along, side * (depth / 2 - 0.25)])
          if (side < 0 && sofa) continue
          chair(b, along, side * (depth / 2 + 0.355), side > 0 ? 0 : Math.PI, colors.seat)
        }
      }
    } else {
      // Sit in a circle. Big groups move back, so chairs do not overlap.
      const circle = Math.max(radius + (isRound ? 0.28 : 0.52), (guests * 0.52) / (Math.PI * 2))
      const start = guests === 4 && isRound ? Math.PI / 4 : Math.PI / 2
      for (let i = 0; i < guests; i++) {
        const a = (i / guests) * Math.PI * 2 + start
        plates.push([Math.cos(a) * (radius - 0.2), Math.sin(a) * (radius - 0.2)])
        chair(b, Math.cos(a) * circle, Math.sin(a) * circle, a - Math.PI / 2, colors.seat)
      }
    }

    b.object(0, 0, 2, () => {
      if (isRound) {
        b.cylinder(0, 0, 0, 0.3, 0.05, C.ink)
        b.cylinder(0, 0, 0.05, 0.06, 0.6, C.ink, { sides: 6 })
        b.cylinder(0, 0, 0.56, radius, 0.22, colors.cloth, { sides: 18 })
      } else {
        b.box(-0.06, -0.06, 0, 0.12, 0.12, 0.7, C.ink)
        b.box(-width / 2, -depth / 2, 0.56, width, depth, 0.22, colors.cloth)
      }
    })

    b.object(
      0,
      0,
      2,
      () => {
        if (state === 'booked' || state === 'blocked') {
          b.box(-0.16, -0.03, 0.79, 0.32, 0.07, 0.2, C.white)
          return
        }
        for (const [plateX, plateY] of plates) {
          b.cylinder(plateX, plateY, 0.79, 0.15, 0.015, C.white, { sides: 12 })
        }
        b.cylinder(0, 0, 0.79, 0.055, 0.16, C.white, { topColor: C.sky, sides: 8 })
        b.blob(0, 0, 1.03, 0.11, t.number % 2 ? C.rose : C.tomato)
        b.blob(0.1, 0.03, 0.99, 0.07, C.butter)
      },
      true,
    )
  })
}

/** Drawn around (0, 0). A plant of size 1 is 0.8 m wide. */
function plant(b: SceneBuilder, size: number) {
  b.object(0, 0, 1.5, () => b.shadow(0, 0, 0.42 * size))
  b.object(0, 0, 2, () =>
    b.cylinder(0, 0, 0, 0.2 * size, 0.4 * size, C.rose, {
      topColor: C.olive,
      sides: 10,
      topRadius: 0.27 * size,
    }),
  )
  b.object(
    0,
    0,
    2,
    () => {
      b.blob(-0.13 * size, 0, 0.72 * size, 0.3 * size, C.leaf)
      b.blob(0.17 * size, 0.05, 0.86 * size, 0.27 * size, C.leafLight)
      b.blob(0, -0.06, 1.12 * size, 0.24 * size, C.leaf)
    },
    true,
  )
}

function stage(b: SceneBuilder, w: number, h: number, againstWall: boolean) {
  b.object(0, 0, 1.2, () => {
    if (againstWall) {
      const strips = Math.max(2, Math.round(w / 0.45))
      const step = w / strips
      for (let i = 0; i < strips; i++) {
        const left = -w / 2 + i * step
        b.upright(-h / 2 - 0.04, left, 0.3, left + step, 2.7, i % 2 ? C.deep : C.sky, false)
      }
    }
    b.box(-w / 2, -h / 2, 0, w, h, 0.3, C.wood, C.woodLight)
  })
  b.object(0, 0, 2, () => {
    b.cylinder(0, 0, 0.3, 0.16, 0.03, C.ink)
    b.cylinder(0, 0, 0.33, 0.02, 1.15, C.ink, { sides: 6 })
    b.blob(0, 0, 1.55, 0.09, C.ink)
  })
  if (w < 2.8 || h < 1.2) return // No space for the speaker and the drum.
  b.object(1, -0.25, 2, () => b.box(0.75, -0.55, 0.3, 0.55, 0.45, 0.8, C.ink))
  b.object(-1, -0.3, 2, () =>
    b.cylinder(-1, -0.3, 0.3, 0.3, 0.42, C.tomato, { topColor: C.white, sides: 12 }),
  )
}

/** Runs along x, with stools on the +y side. */
function counter(b: SceneBuilder, length: number, depth: number, withAwning: boolean) {
  const parts = Math.max(1, Math.round(length))
  const step = length / parts
  for (let i = 0; i < parts; i++) {
    const left = -length / 2 + i * step
    const middle = left + step / 2
    b.object(middle, 0, 2, () =>
      b.box(left, -depth / 2, 0, step, depth, 0.95, i % 2 ? C.sky : C.white, C.wood),
    )
    const stoolY = depth / 2 + 0.55
    b.object(middle, stoolY, 2, () => {
      b.cylinder(middle, stoolY, 0, 0.05, 0.6, C.ink, { sides: 6 })
      b.cylinder(middle, stoolY, 0.6, 0.2, 0.08, C.rose, { sides: 10 })
    })
  }
  const till = length / 4
  b.object(till, 0, 2, () => b.box(till - 0.3, -0.3, 0.95, 0.6, 0.5, 0.45, C.tomato), true)
  if (length >= 2) {
    const cake = -length / 10
    b.object(
      cake,
      0,
      2,
      () => {
        b.cylinder(cake, 0, 0.95, 0.2, 0.05, C.white)
        b.blob(cake, 0, 1.1, 0.14, C.butter)
      },
      true,
    )
  }
  if (!withAwning) return
  b.object(0, -depth / 2, 3, () => {
    const strips = Math.round(length / 0.5) + 1
    const back = -depth / 2 - 0.3
    for (let i = 0; i < strips; i++) {
      const x = -length / 2 - 0.3 + i * 0.5
      b.panel(
        [[x, back, 2.75], [x + 0.5, back, 2.75], [x + 0.5, back + 1.2, 2.2], [x, back + 1.2, 2.2]],
        i % 2 ? C.white : C.leaf,
      )
    }
  })
}

function washroom(b: SceneBuilder, w: number, h: number) {
  b.object(0, 0, 2, () => {
    b.box(-w / 2, -h / 2, 0, w, h, 2.2, C.sage, C.white)
    const door = Math.min(0.45, w / 3)
    b.upright(h / 2 + 0.02, -door, 0, door, 1.75, C.deep)
    b.upright(h / 2 + 0.04, door - 0.2, 0.8, door - 0.12, 0.9, C.butter)
  })
}

function sofa(b: SceneBuilder, w: number, h: number, againstWall: boolean) {
  b.object(0, 0, againstWall ? 1.6 : 2, () => {
    b.box(-w / 2, -h / 2, 0, w, h / 3, 1, C.leaf)
    b.box(-w / 2, -h / 6, 0, w, (h * 2) / 3, 0.45, C.leafLight)
  })
}

function umbrella(b: SceneBuilder, radius: number, overTable: boolean) {
  b.object(0, 0.02, 3, () => {
    const start = overTable ? 0.8 : 0
    b.cylinder(0, 0, start, 0.04, 2.3 - start, C.wood, { sides: 6 })
    b.cylinder(0, 0, 2.05, radius, 0.55, [C.pink, C.white], { sides: 12, topRadius: 0.06 })
  })
}

/** A window that is not on the back wall, so it gets its own piece of wall. */
function standingWindow(b: SceneBuilder, w: number, h: number) {
  b.object(0, 0, 2, () => {
    b.box(-w / 2, -h / 2, 0, w, h, 1.7, C.pink)
    for (const y of [h / 2 + 0.01, -h / 2 - 0.01]) {
      b.upright(y, -w * 0.37, 0.35, w * 0.37, 1.45, C.white)
      b.upright(y * 1.02, -w * 0.32, 0.45, w * 0.32, 1.35, C.sky)
    }
  })
}

function door(b: SceneBuilder, w: number, h: number) {
  b.object(0, 0, 2, () => {
    b.box(-w / 2, -h / 2, 0, w, h, 2, C.wood)
    b.upright(h / 2 + 0.01, w / 2 - 0.2, 0.95, w / 2 - 0.12, 1.05, C.butter)
  })
}

/** A striped doormat. */
function entrance(b: SceneBuilder, w: number, h: number) {
  b.object(0, 0, 1.2, () => {
    const strips = Math.max(2, Math.round(w / 0.25))
    for (let i = 0; i < strips; i++) {
      const x1 = -w / 2 + (i * w) / strips
      const x2 = x1 + w / strips
      b.panel(
        [[x1, -h / 2, 0.02], [x2, -h / 2, 0.02], [x2, h / 2, 0.02], [x1, h / 2, 0.02]],
        i % 2 ? C.white : C.rose,
        false,
      )
    }
  })
}

const isOnBackWall = (item: FloorItem) =>
  centreOf(item).y < 0.5 && item.rotation % 180 === 0

function item(b: SceneBuilder, it: FloorItem, floor: RoomFloor) {
  const { x, y } = centreOf(it)
  const { width: w, height: h } = it
  b.at(x, y, radians(it.rotation), () => {
    switch (it.kind) {
      case 'chair':
        return chair(b, 0, 0, 0, C.rose)
      case 'plant':
        return plant(b, Math.min(w, h) / 0.8)
      case 'washroom':
        return washroom(b, w, h)
      case 'counter':
        if (h <= w) return counter(b, w, h, false)
        return b.at(0, 0, -Math.PI / 2, () =>
          counter(b, h, w, it.x < 0.5 && it.rotation === 0),
        )
      case 'stage':
        return stage(b, w, h, it.y < 0.5 && it.rotation === 0)
      case 'sofa':
        return sofa(b, w, h, isOnBackWall(it))
      case 'umbrella': {
        const overTable = floor.tables.some((t) => {
          const c = centreOf(t)
          return Math.hypot(c.x - x, c.y - y) < Math.min(t.width, t.height) / 2
        })
        return umbrella(b, Math.min(w, h) / 2, overTable)
      }
      case 'wall':
        return b.object(0, 0, 2, () => b.box(-w / 2, -h / 2, 0, w, h, 1.2, C.blush, C.pink))
      case 'door':
        return door(b, w, h)
      case 'entrance':
        return entrance(b, w, h)
      case 'window':
        // Windows on the back wall are painted together with the wall.
        return isOnBackWall(it) ? undefined : standingWindow(b, w, h)
    }
  })
}

/* ---------- The room itself ---------- */

/** A window with a view of the garden, painted flat on the back wall. */
function wallWindow(b: SceneBuilder, x: number, w: number) {
  const k = w / 2.5
  b.upright(0.02, x, 1.05, x + w, 2.5, C.white)
  b.upright(0.03, x + 0.1, 1.15, x + w - 0.1, 2.4, C.sky, false)
  b.panel(
    [
      [x + 0.1, 0.035, 1.15],
      [x + w - 0.1, 0.035, 1.15],
      [x + w - 0.1, 0.035, 1.55],
      [x + 1.8 * k, 0.035, 1.75],
      [x + 1.1 * k, 0.035, 1.5],
      [x + 0.5 * k, 0.035, 1.7],
      [x + 0.1, 0.035, 1.55],
    ],
    C.leaf,
    false,
  )
  b.upright(0.04, x + w / 2 - 0.05, 1.1, x + w / 2 + 0.05, 2.45, C.white, false)
}

/**
 * Where the inside ends. An outdoor zone across the whole front of the floor
 * becomes a garden without walls.
 */
function indoorDepth({ width, height, zones }: RoomFloor) {
  const garden = zones.find(
    (z) =>
      OUTDOOR.includes(z.kind) &&
      z.y > 0 &&
      z.width >= width * 0.95 &&
      z.y + z.height >= height - 0.1,
  )
  return garden ? garden.y : height
}

function shell(b: SceneBuilder, floor: RoomFloor, inside: number) {
  const { width: W, height: H } = floor

  b.object(W / 2, H / 2, 0, () => {
    const flat = (x1: number, y1: number, x2: number, y2: number, color: string) =>
      b.face([[x1, y1, 0], [x2, y1, 0], [x2, y2, 0], [x1, y2, 0]], color, null, false)
    for (let i = 0; i < W; i++) {
      for (let j = 0; j < inside; j++) {
        flat(i, j, Math.min(i + 1, W), Math.min(j + 1, inside), (i + j) % 2 ? C.tile : C.white)
      }
    }
    for (let j = 0; inside + j * 0.5 < H; j++) {
      const y = inside + j * 0.5
      flat(0, y, W, Math.min(y + 0.5, H), j % 2 ? C.grassDark : C.grass)
    }
    b.face([[0, H, -0.35], [W, H, -0.35], [W, H, 0], [0, H, 0]], C.olive)
  })

  b.object(W / 2, 0, 1, () => {
    // The "centre" is outside the room, so each wall is only seen from inside.
    const wall = (from: [number, number], to: [number, number], outside: Vec3) => {
      for (const [top, color] of [[WALL_HEIGHT, C.blush], [0.9, C.pink]] as const) {
        b.face([[...from, 0], [...to, 0], [...to, top], [...from, top]], color, outside)
      }
    }
    wall([0, 0], [W, 0], [W / 2, -1, 1])
    wall([0, 0], [0, inside], [-1, inside / 2, 1])
    wall([W, 0], [W, inside], [W + 1, inside / 2, 1])

    for (const it of floor.items) {
      if (it.kind === 'window' && isOnBackWall(it)) wallWindow(b, it.x, it.width)
    }
    const flags = Math.max(1, Math.round(W / 0.5))
    const step = W / flags
    for (let i = 0; i < flags; i++) {
      b.panel(scallop(i * step, step, 0.05, 2.95, 0.2), i % 2 ? C.white : C.rose, false)
    }
    b.upright(0.05, 0, 2.93, W, WALL_HEIGHT, C.rose, false)
  })

  // A low fence before the garden, with a 2 m opening in the middle.
  if (inside < H) {
    const gap = Math.floor(W / 2) - 1
    for (let i = 0; i < W; i++) {
      if (i === gap || i === gap + 1) continue
      const length = Math.min(1, W - i)
      b.object(i + length / 2, inside, 2, () =>
        b.box(i, inside - 0.07, 0, length, 0.14, 0.55, C.white, C.rose),
      )
    }
  }
}

export function buildRoom(floor: RoomFloor, options: RoomOptions = {}): Scene {
  const b = new SceneBuilder()
  const zoneKinds = new Map(floor.zones.map((z) => [z.id, z.kind]))
  if (options.shell !== false) shell(b, floor, indoorDepth(floor))
  for (const it of floor.items) item(b, it, floor)
  for (const t of floor.tables) {
    const kind = t.zone ? zoneKinds.get(t.zone) : undefined
    table(
      b,
      t,
      options.tableStates?.[t.id] ?? 'available',
      tableColors(kind, options.themeColor),
      floor.items,
    )
  }
  return b.scene
}

/* ---------- The little shop front on restaurant cards ---------- */

export function buildShop(wallColor: string, awningColor: string): Scene {
  const b = new SceneBuilder()
  b.object(0, 0, 0, () => b.disc(0, 1, 4.4, C.sage))
  b.object(0, 0, 2, () => b.box(-2, -1.4, 0, 4, 2.8, 3, wallColor, C.white))
  b.object(0, 1.4, 3, () => {
    b.upright(1.42, -1.7, 0, -0.8, 1.8, C.olive)
    b.upright(1.44, -1.55, 0.8, -0.95, 1.65, C.sky)
    b.upright(1.42, -0.45, 0.6, 1.7, 1.8, C.white)
    b.upright(1.44, -0.33, 0.72, 1.58, 1.7, C.sky)
    b.upright(1.45, 0.58, 0.72, 0.67, 1.7, C.white)
    const step = 0.525
    for (let i = 0; i < 8; i++) {
      const x = -2.1 + i * step
      const color = i % 2 ? C.white : awningColor
      b.panel(
        [[x, 1.42, 2.65], [x + step, 1.42, 2.65], [x + step, 2.2, 2.05], [x, 2.2, 2.05]],
        color,
      )
      b.panel(scallop(x, step, 2.2, 2.05, 0.24), color)
    }
  })
  b.at(-2.5, 1.7, 0, () => plant(b, 1.1))
  b.at(2.6, 1.6, 0, () => plant(b, 1.25))
  chair(b, 1.2, 3.3, 0, C.rose)
  b.object(1.2, 2.5, 2.5, () => {
    b.cylinder(1.2, 2.5, 0, 0.05, 0.6, C.ink, { sides: 6 })
    b.cylinder(1.2, 2.5, 0.6, 0.5, 0.1, C.butter)
  })
  return b.scene
}
