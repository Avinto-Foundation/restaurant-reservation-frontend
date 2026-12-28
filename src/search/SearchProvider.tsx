import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { defaultSlot, readSearch, writeSearch, type Search } from './search'
import { SearchContext, type SearchState } from './searchContext'

/** Changes this close together, such as arrow keys in a list, are one Back step. */
const ONE_STEP_MS = 1000

/** The page address is the only place where the choices are kept. */
export function SearchProvider({ children }: { children: ReactNode }) {
  const location = useLocation()
  const navigate = useNavigate()
  const lastChange = useRef(-ONE_STEP_MS)
  const [suggestion, setSuggestion] = useState(defaultSlot)

  // A page that stays open must not suggest a time that has passed.
  useEffect(() => {
    const timer = setInterval(() => {
      const next = defaultSlot()
      setSuggestion((old) => (old.date === next.date ? old : next))
    }, 30_000)
    return () => clearInterval(timer)
  }, [])

  const value = useMemo<SearchState>(() => {
    const isHome = location.pathname === '/'
    const hasResults = isHome || location.pathname === '/restaurants'
    // A restaurant's page keeps the choices, so the header shows them there too.
    const hasChoices = hasResults || location.pathname.startsWith('/restaurants/')
    const chosen = readSearch(new URLSearchParams(hasChoices ? location.search : ''))
    const isSuggestion = isHome && !chosen.slot
    const search: Search = isSuggestion ? { ...chosen, slot: suggestion } : chosen

    return {
      search,
      isSuggestion,
      change({ slot, ...rest }, { showResults = false } = {}) {
        const next: Search = { ...search, ...rest }
        if (slot === null) next.slot = null
        else if (slot) next.slot = { ...(search.slot ?? suggestion), ...slot }

        const now = performance.now()
        const isSameStep = now - lastChange.current < ONE_STEP_MS
        lastChange.current = now
        void navigate(
          { pathname: isHome ? '/' : '/restaurants', search: writeSearch(next).toString() },
          {
            replace: hasResults && isSameStep,
            preventScrollReset: hasResults,
            state: { showResults },
          },
        )
      },
    }
  }, [location, navigate, suggestion])

  return <SearchContext value={value}>{children}</SearchContext>
}
