import { useEffect, useRef, useState } from 'react'
import { toApiError } from '../api/errors'
import { restaurantsApi } from '../api/restaurants'
import type { FoundRestaurant, Page } from '../api/types'
import { writeSearch, type Search } from './search'

interface Loaded {
  /** The search this belongs to. An answer for an older search is not shown. */
  id: string
  restaurants: FoundRestaurant[]
  count: number
  nextPage: number | null
  /** Nothing was free, so these are all restaurants, without times. */
  isPlainList: boolean
  error: string
  busy: boolean
}

function errorText(caught: unknown): string {
  const error = toApiError(caught)
  return Object.values(error.fields)[0] ?? error.message
}

/**
 * Restaurants for this search, page by page. With orPlainList, a search that
 * finds nothing is repeated without the date, time and guests.
 */
export function useRestaurants(search: Search, { orPlainList = false } = {}) {
  const [attempt, setAttempt] = useState(1)
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const moreRef = useRef<AbortController | null>(null)

  const query = writeSearch(search).toString()
  const plainQuery = writeSearch({ ...search, slot: null }).toString()
  const id = `${query} ${orPlainList} ${attempt}`

  useEffect(() => {
    const controller = new AbortController()

    async function load() {
      let answer: Page<FoundRestaurant>
      let isPlainList = false
      try {
        answer = await restaurantsApi.list(query, 1, controller.signal)
        if (orPlainList && answer.count === 0) {
          answer = await restaurantsApi.list(plainQuery, 1, controller.signal)
          isPlainList = true
        }
      } catch (caught) {
        if (controller.signal.aborted) return
        setLoaded({
          id,
          restaurants: [],
          count: 0,
          nextPage: null,
          isPlainList: false,
          error: errorText(caught),
          busy: false,
        })
        return
      }
      if (controller.signal.aborted) return
      setLoaded({
        id,
        restaurants: answer.results,
        count: answer.count,
        nextPage: answer.next ? 2 : null,
        isPlainList,
        error: '',
        busy: false,
      })
    }

    void load()
    return () => {
      controller.abort()
      moreRef.current?.abort()
    }
  }, [id, query, plainQuery, orPlainList])

  const current = loaded?.id === id ? loaded : null

  async function loadMore() {
    if (!current || current.busy || current.nextPage === null) return
    const page = current.nextPage
    const controller = new AbortController()
    moreRef.current = controller
    setLoaded({ ...current, busy: true, error: '' })
    try {
      const answer = await restaurantsApi.list(
        current.isPlainList ? plainQuery : query,
        page,
        controller.signal,
      )
      if (controller.signal.aborted) return
      setLoaded({
        ...current,
        restaurants: [...current.restaurants, ...answer.results],
        count: answer.count,
        nextPage: answer.next ? page + 1 : null,
        error: '',
      })
    } catch (caught) {
      if (!controller.signal.aborted) setLoaded({ ...current, error: errorText(caught) })
    }
  }

  return {
    isLoading: current === null,
    restaurants: current?.restaurants ?? [],
    count: current?.count ?? 0,
    isPlainList: current?.isPlainList ?? false,
    error: current?.error ?? '',
    isLoadingMore: current?.busy ?? false,
    hasMore: current !== null && current.nextPage !== null,
    loadMore: () => void loadMore(),
    retry: () => setAttempt((n) => n + 1),
  }
}

export type RestaurantResults = ReturnType<typeof useRestaurants>
