import { createContext, useContext } from 'react'
import type { User } from '../api/types'

export interface Auth {
  /** loading: checking a saved login. error: the server did not answer. */
  status: 'loading' | 'ready' | 'error'
  user: User | null
  login: (email: string, password: string) => Promise<void>
  logout: () => void
  /** Check the saved login again after an error. */
  retry: () => void
}

export const AuthContext = createContext<Auth | null>(null)

export function useAuth(): Auth {
  const auth = useContext(AuthContext)
  if (!auth) throw new Error('useAuth must be used inside <AuthProvider>.')
  return auth
}
