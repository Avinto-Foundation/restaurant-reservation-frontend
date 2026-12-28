import { request } from './client'
import { ApiError } from './errors'
import type { FloorLayout, FoundRestaurant, ManagedRestaurant, Page, Restaurant } from './types'

export interface RestaurantInput {
  name: string
  description: string
  city: string
  address: string
  cuisine: string
  primary_color: string
  secondary_color: string
  is_published: boolean
  /** Only set when the manager picked a new picture. */
  logo: File | null
}

const MANAGE = '/manage/restaurant/'

function toBody({ logo, ...fields }: RestaurantInput): object {
  if (!logo) return fields
  const form = new FormData()
  for (const [name, value] of Object.entries(fields)) {
    form.append(name, String(value))
  }
  form.append('logo', logo)
  return form
}

export const restaurantsApi = {
  /** The query holds the filters, such as "city=Lalitpur&search=momo". */
  list: (query: string, page: number, signal?: AbortSignal) =>
    request<Page<FoundRestaurant>>(
      `/restaurants/?${query ? `${query}&` : ''}page=${page}`,
      { signal },
    ),

  get: (slug: string, signal?: AbortSignal) =>
    request<Restaurant>(`/restaurants/${encodeURIComponent(slug)}/`, { signal }),

  /** The published floors. 404 until the manager has published them. */
  floors: (slug: string, signal?: AbortSignal) =>
    request<FloorLayout[]>(`/restaurants/${encodeURIComponent(slug)}/floors/`, { signal }),

  cities: (signal?: AbortSignal) => request<string[]>('/cities/', { signal }),

  /** The manager's own restaurant, or null when there is none yet. */
  async mine(signal?: AbortSignal): Promise<ManagedRestaurant | null> {
    try {
      return await request<ManagedRestaurant>(MANAGE, { auth: true, signal })
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null
      throw error
    }
  },

  create: (input: RestaurantInput) =>
    request<ManagedRestaurant>(MANAGE, {
      method: 'POST',
      body: toBody(input),
      auth: true,
    }),

  update: (input: RestaurantInput) =>
    request<ManagedRestaurant>(MANAGE, {
      method: 'PATCH',
      body: toBody(input),
      auth: true,
    }),
}
