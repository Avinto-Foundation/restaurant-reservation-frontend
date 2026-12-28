import { createContext, useContext } from 'react'
import type { Search, Slot } from './search'

export interface SearchChange {
  city?: string
  text?: string
  /** One value is enough: the other two keep what the visitor sees. null: any time. */
  slot?: Partial<Slot> | null
}

export interface SearchState {
  /** What the header shows, and what the page must look for. */
  search: Search
  /** The date, time and guests are our suggestion. The visitor chose nothing yet. */
  isSuggestion: boolean
  /** Put new choices in the page address. */
  change: (change: SearchChange, options?: { showResults?: boolean }) => void
}

export const SearchContext = createContext<SearchState | null>(null)

export function useSearch(): SearchState {
  const value = useContext(SearchContext)
  if (!value) throw new Error('useSearch only works inside <SearchProvider>')
  return value
}
