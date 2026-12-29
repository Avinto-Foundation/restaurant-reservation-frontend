import { restaurantsApi } from '../api/restaurants'
import { useLoad } from './useLoad'

/** The restaurant and its floors, for pages that only know the slug. */
export const usePlace = (slug: string | null) => useLoadPlace(slug).data

/** The same, for pages that cannot work without it and must show a problem. */
export function useLoadPlace(slug: string | null) {
  return useLoad(slug, async (signal) => {
    const [restaurant, floors] = await Promise.all([
      restaurantsApi.get(slug!, signal),
      restaurantsApi.floors(slug!, signal),
    ])
    return { restaurant, floors: floors.sort((a, b) => a.position - b.position) }
  })
}

export type Place = NonNullable<ReturnType<typeof usePlace>>

export function findTable(place: Place | null, tableId: string) {
  for (const floor of place?.floors ?? []) {
    const table = floor.tables.find(({ id }) => id === tableId)
    if (table) return { floor, table, zone: floor.zones.find(({ id }) => id === table.zone) }
  }
  return null
}
