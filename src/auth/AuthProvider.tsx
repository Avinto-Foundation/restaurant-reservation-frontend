import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { authApi } from '../api/auth'
import { setSessionExpiredHandler } from '../api/client'
import { ApiError } from '../api/errors'
import { tokens } from '../api/tokens'
import type { User } from '../api/types'
import { AuthContext, type Auth } from './authContext'

/** Knows who is logged in and shares it with every page. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [status, setStatus] = useState<Auth['status']>(() =>
    tokens.refresh() ? 'loading' : 'ready',
  )

  // The token does not say which role the user has, so ask the server.
  useEffect(() => {
    if (status !== 'loading') return
    const controller = new AbortController()
    authApi
      .me(controller.signal)
      .then((me) => {
        setUser(me)
        setStatus('ready')
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        const isLoggedOut = error instanceof ApiError && error.status === 401
        setStatus(isLoggedOut ? 'ready' : 'error')
      })
    return () => controller.abort()
  }, [status])

  useEffect(() => {
    setSessionExpiredHandler(() => setUser(null))
    return () => setSessionExpiredHandler(() => {})
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    tokens.save(await authApi.login(email, password))
    try {
      setUser(await authApi.me())
      setStatus('ready')
    } catch (error) {
      tokens.clear()
      throw error
    }
  }, [])

  // The API has no logout endpoint, so logging out means forgetting the tokens.
  const logout = useCallback(() => {
    tokens.clear()
    setUser(null)
    setStatus('ready')
  }, [])

  const retry = useCallback(() => setStatus('loading'), [])

  const auth = useMemo(
    () => ({ status, user, login, logout, retry }),
    [status, user, login, logout, retry],
  )
  return <AuthContext value={auth}>{children}</AuthContext>
}
