import { restaurantsApi } from '../api/restaurants'
import { useLoad } from './useLoad'

/** The restaurant and its floors, for pages that only know the slug. */
export function usePlace(slug: string | null) {
  const { data } = useLoad(slug, async (signal) => {
    const [restaurant, floors] = await Promise.all([
      restaurantsApi.get(slug!, signal),
      restaurantsApi.floors(slug!, signal),
    ])
    return { restaurant, floors }
  })
  return data
}

export type Place = NonNullable<ReturnType<typeof usePlace>>

export function findTable(place: Place | null, tableId: string) {
  for (const floor of place?.floors ?? []) {
    const table = floor.tables.find(({ id }) => id === tableId)
    if (table) return { floor, table, zone: floor.zones.find(({ id }) => id === table.zone) }
  }
  return null
}
