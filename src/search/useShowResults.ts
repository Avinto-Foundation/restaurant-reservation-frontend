import { useEffect, type RefObject } from 'react'
import { useLocation, useNavigationType } from 'react-router'

/**
 * After a search, move the keyboard focus to the title above the results.
 * Refresh and Back do not do this: they keep the visitor's place.
 */
export function useShowResults(
  titleRef: RefObject<HTMLElement | null>,
  { scroll = false } = {},
) {
  const { key, state } = useLocation()
  const isNew = useNavigationType() !== 'POP'
  const wanted = isNew && Boolean((state as { showResults?: boolean } | null)?.showResults)

  useEffect(() => {
    if (!wanted) return
    titleRef.current?.focus({ preventScroll: true })
    if (scroll) titleRef.current?.scrollIntoView()
  }, [key, wanted, scroll, titleRef])
}
