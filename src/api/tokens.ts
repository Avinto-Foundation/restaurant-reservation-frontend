import type { Tokens } from './types'

// localStorage keeps the login after a page reload. The trade-off: any script
// running on this site could read it, so we never add untrusted scripts.
const ACCESS = 'sweetable.access'
const REFRESH = 'sweetable.refresh'

export const tokens = {
  access: () => localStorage.getItem(ACCESS),
  refresh: () => localStorage.getItem(REFRESH),
  save({ access, refresh }: Tokens) {
    localStorage.setItem(ACCESS, access)
    localStorage.setItem(REFRESH, refresh)
  },
  saveAccess(access: string) {
    localStorage.setItem(ACCESS, access)
  },
  clear() {
    localStorage.removeItem(ACCESS)
    localStorage.removeItem(REFRESH)
  },
}
