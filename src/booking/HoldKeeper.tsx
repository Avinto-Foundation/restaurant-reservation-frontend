import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router'
import { releaseIfLeft } from './holdStore'

/**
 * Wraps every page. A held table is given back as soon as the guest goes to a
 * page that is not about it. A refresh stays on the same page, so it is kept.
 */
export function HoldKeeper() {
  // A new object for every step, also when a step ends at the same address.
  const location = useLocation()
  useEffect(() => releaseIfLeft(), [location])
  return <Outlet />
}
