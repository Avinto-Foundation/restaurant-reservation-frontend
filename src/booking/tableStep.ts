import { useSyncExternalStore } from 'react'
import type { Insets } from '../room/fit'

// For the pages where a guest picks a table on the map.

export type View = 'plan' | '3d' | 'list'

const NARROW = window.matchMedia('(max-width: 900px)')
export const useIsNarrow = () =>
  useSyncExternalStore(
    (listener) => {
      NARROW.addEventListener('change', listener)
      return () => NARROW.removeEventListener('change', listener)
    },
    () => NARROW.matches,
  )

// How much of the map is under the panels. The numbers match TablesPage.css.
export const WIDE_ROOM: Insets = { top: 84, right: 384, bottom: 96, left: 24 }
export const WIDE_SEAT: Insets = { top: 0, right: 420, bottom: 0, left: 0 }
export const NARROW_ROOM: Insets = { top: 16, right: 14, bottom: 84, left: 14 }
export const NARROW_SEAT: Insets = { top: 0, right: 0, bottom: 0, left: 0 }
