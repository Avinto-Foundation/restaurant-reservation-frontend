// The shapes the Django API sends. See the backend README.

export type Role = 'guest' | 'manager' | 'staff'

export interface User {
  id: number
  email: string
  full_name: string
  phone: string
  role: Role
}

export interface Tokens {
  access: string
  refresh: string
}

export interface RegisterInput {
  email: string
  full_name: string
  password: string
  phone: string
  /** Nobody can register as staff. */
  role: 'guest' | 'manager'
}

export interface Page<T> {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}

export interface RestaurantImage {
  id: number
  image: string
  order: number
}

export interface Restaurant {
  name: string
  slug: string
  description: string
  city: string
  address: string
  cuisine: string
  logo: string | null
  primary_color: string
  secondary_color: string
  timezone: string
  booking_minutes: number
  /** Of the deposits. */
  currency: string
  /** Money arrives as text, such as "500.00", so no digits are lost. */
  default_deposit: string
  images: RestaurantImage[]
}

export interface FreeTime {
  /** For example 19:30, on the restaurant's clock. */
  time: string
  starts_at: string
  ends_at: string
}

/** One search result. Both fields are null when no date was asked for. */
export interface FoundRestaurant extends Restaurant {
  requested_time_available: boolean | null
  /** Up to three times, the nearest to the asked time first. */
  available_times: FreeTime[] | null
}

export interface ManagedRestaurant extends Restaurant {
  id: number
  is_published: boolean
  layout_status: LayoutStatus
  layout_published_at: string | null
  layout_published_by: string | null
}

export type LayoutStatus = 'draft' | 'published'

// Floor plans. Every size and position is in metres. x and y are the top-left
// corner before rotation; objects turn clockwise around their centre.

export type ZoneKind =
  | 'indoor'
  | 'balcony'
  | 'riverside'
  | 'oceanside'
  | 'window'
  | 'stage'
  | 'terrace'
  | 'bar'
  | 'other'

export type TableShape = 'round' | 'square' | 'rectangle'

export type ItemKind =
  | 'chair'
  | 'plant'
  | 'window'
  | 'washroom'
  | 'counter'
  | 'stage'
  | 'wall'
  | 'door'
  | 'sofa'
  | 'umbrella'
  | 'entrance'

interface LayoutBox {
  id: string
  x: number
  y: number
  width: number
  height: number
}

export interface Zone extends LayoutBox {
  name: string
  kind: ZoneKind
}

export interface TablePhoto {
  id: number
  image: string
}

export interface FloorTable extends LayoutBox {
  /** Id of the zone the table is in. The server works it out. */
  zone: string | null
  number: number
  shape: TableShape
  min_guests: number
  max_guests: number
  features: string[]
  is_joinable: boolean
  rotation: number
  is_premium: boolean
  /** null means the restaurant's default_deposit. */
  deposit: string | null
  photos: TablePhoto[]
}

export interface FloorItem extends LayoutBox {
  kind: ItemKind
  label: string
  rotation: number
}

/** A floor without the things on it. */
export interface Floor {
  id: number
  name: string
  position: number
  width: number
  height: number
  version: number
  /** Only in the manager's answers. */
  layout_status?: LayoutStatus
}

export interface FloorLayout extends Floor {
  zones: Zone[]
  tables: FloorTable[]
  items: FloorItem[]
}
