import type { Vec3 } from './camera'

/** One flat, coloured polygon in the room. */
export interface Face {
  points: Vec3[]
  color: string
  /** Middle of the solid it belongs to. Used to hide faces turned away. */
  centre: Vec3 | null
  outline: boolean
  /** A shadow: painted as it is, without light. */
  isShadow?: boolean
}

/** A group of faces that is sorted and painted together. */
export interface SceneObject {
  x: number
  y: number
  /** Lower layers are painted first: floor 0, walls 1, furniture 2, roof 3. */
  layer: number
  /** Stands on top of something, so it stays visible from a close seat. */
  onTop: boolean
  faces: Face[]
}

export type Scene = SceneObject[]

const FULL_TURN = Math.PI * 2

/** Small drawing kit: boxes, cylinders and blobs made of flat faces. */
export class SceneBuilder {
  readonly scene: Scene = []
  private originX = 0
  private originY = 0
  private angle = 0
  private faces: Face[] = []

  /** From local coordinates to room coordinates. */
  point(x: number, y: number, z: number): Vec3 {
    const cos = Math.cos(this.angle)
    const sin = Math.sin(this.angle)
    return [
      this.originX + x * cos - y * sin,
      this.originY + x * sin + y * cos,
      z,
    ]
  }

  /** Everything drawn inside `draw` is moved to (x, y) and turned. */
  at(x: number, y: number, angle: number, draw: () => void) {
    const { originX, originY, angle: oldAngle } = this
    const [newX, newY] = this.point(x, y, 0)
    this.originX = newX
    this.originY = newY
    this.angle += angle
    draw()
    this.originX = originX
    this.originY = originY
    this.angle = oldAngle
  }

  object(x: number, y: number, layer: number, draw: () => void, onTop = false) {
    const [worldX, worldY] = this.point(x, y, 0)
    this.faces = []
    this.scene.push({ x: worldX, y: worldY, layer, onTop, faces: this.faces })
    draw()
  }

  /** Points here are already room coordinates. */
  face(points: Vec3[], color: string, centre: Vec3 | null = null, outline = true) {
    this.faces.push({ points, color, centre, outline })
  }

  /** Like face, but the points are local coordinates. */
  panel(points: Vec3[], color: string, outline = true) {
    this.face(points.map((p) => this.point(...p)), color, null, outline)
  }

  /** An upright rectangle facing the front, from (x1, z1) to (x2, z2). */
  upright(
    y: number,
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    color: string,
    outline = true,
  ) {
    this.panel([[x1, y, z1], [x2, y, z1], [x2, y, z2], [x1, y, z2]], color, outline)
  }

  box(
    x: number,
    y: number,
    z: number,
    width: number,
    depth: number,
    height: number,
    color: string,
    topColor = color,
  ) {
    const a = this.point(x, y, z)
    const b = this.point(x + width, y, z)
    const c = this.point(x + width, y + depth, z)
    const d = this.point(x, y + depth, z)
    const up = (p: Vec3): Vec3 => [p[0], p[1], z + height]
    const centre = this.point(x + width / 2, y + depth / 2, z + height / 2)
    this.face([up(a), up(b), up(c), up(d)], topColor, centre)
    this.face([a, b, up(b), up(a)], color, centre)
    this.face([b, c, up(c), up(b)], color, centre)
    this.face([c, d, up(d), up(c)], color, centre)
    this.face([d, a, up(a), up(d)], color, centre)
  }

  private ring(x: number, y: number, z: number, radius: number, sides: number) {
    return Array.from({ length: sides }, (_, i) => {
      const a = (i / sides) * FULL_TURN + 0.2
      return this.point(x + radius * Math.cos(a), y + radius * Math.sin(a), z)
    })
  }

  cylinder(
    x: number,
    y: number,
    z: number,
    radius: number,
    height: number,
    colors: string | string[],
    {
      topColor,
      sides = 14,
      topRadius = radius,
    }: { topColor?: string; sides?: number; topRadius?: number } = {},
  ) {
    const palette = Array.isArray(colors) ? colors : [colors]
    const bottom = this.ring(x, y, z, radius, sides)
    const top = this.ring(x, y, z + height, topRadius, sides)
    const centre = this.point(x, y, z + height / 2)
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides
      this.face(
        [bottom[i], bottom[j], top[j], top[i]],
        palette[i % palette.length],
        centre,
        sides < 10,
      )
    }
    this.face(top, topColor ?? palette[0], centre)
  }

  /** A soft round lump, for leaves and flowers. */
  blob(x: number, y: number, z: number, radius: number, color: string) {
    const sides = 7
    const centre = this.point(x, y, z)
    const rings = [
      [-0.8, 0.6],
      [0, 1],
      [0.75, 0.66],
    ].map(([up, size]) => this.ring(x, y, z + up * radius, radius * size, sides))
    for (let r = 0; r < 2; r++) {
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides
        this.face(
          [rings[r][i], rings[r][j], rings[r + 1][j], rings[r + 1][i]],
          color,
          centre,
          false,
        )
      }
    }
    this.face(rings[2], color, centre, false)
  }

  disc(x: number, y: number, radius: number, color: string) {
    this.face(this.ring(x, y, 0, radius, 28), color, null, false)
  }

  shadow(x: number, y: number, radius: number) {
    this.faces.push({
      points: this.ring(x, y, 0.012, radius, 16),
      color: 'rgba(59,62,31,.16)',
      centre: null,
      outline: false,
      isShadow: true,
    })
  }
}
