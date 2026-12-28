import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router'
import { releaseIfLeft } from './holdStore'

/**
 * Wraps every page. A held table is given back as soon as the guest goes to a
 * page that is not about it. A refresh stays on the same page, so it is kept.
 */
export function HoldKeeper() {
  const { pathname, search } = useLocation()
  useEffect(() => releaseIfLeft(pathname + search), [pathname, search])
  return <Outlet />
}
