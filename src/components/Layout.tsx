import { useEffect, useRef } from 'react'
import { Link, Outlet, ScrollRestoration, useLocation } from 'react-router'
import { useAuth } from '../auth/authContext'
import { SearchBar } from '../search/SearchBar'
import { SearchProvider } from '../search/SearchProvider'
import { Button, ButtonLink } from './Button'
import { Gingham } from './Gingham'
import './Layout.css'

function Header() {
  const { status, user, logout } = useAuth()
  return (
    <header className="site-header">
      <Link to="/" className="logo">
        Sweetable
      </Link>
      <SearchBar />
      <nav aria-label="Account">
        {(user?.role === 'staff' || user?.role === 'manager') && (
          <ButtonLink to="/staff" variant="light">
            Staff screen
          </ButtonLink>
        )}
        {user?.role === 'manager' && (
          <ButtonLink to="/manage/restaurant" variant="light">
            My restaurant
          </ButtonLink>
        )}
        {user?.role === 'guest' && (
          <ButtonLink to="/bookings" variant="light">
            My bookings
          </ButtonLink>
        )}
        {user && (
          <Button variant="light" onClick={logout}>
            Log out
          </Button>
        )}
        {status !== 'loading' && !user && (
          <ButtonLink to="/login" variant="light">
            Sign in
          </ButtonLink>
        )}
      </nav>
    </header>
  )
}

/** Header, page and footer. The page goes where <Outlet> is. */
export function Layout() {
  const { pathname } = useLocation()
  const mainRef = useRef<HTMLElement>(null)
  const lastPath = useRef(pathname)

  // After a page change, move focus to the new page, so keyboard and screen
  // reader users do not stay on a link that is gone.
  useEffect(() => {
    if (lastPath.current === pathname) return
    lastPath.current = pathname
    mainRef.current?.focus({ preventScroll: true })
  }, [pathname])

  return (
    <SearchProvider>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      {pathname === '/' && (
        <>
          <p className="home-banner">Looking for a table to reserve for tonight?</p>
          <div className="home-cloth">
            <Gingham foot="var(--paper)" />
          </div>
        </>
      )}
      <Header />
      <main id="main" ref={mainRef} tabIndex={-1}>
        <Outlet />
      </main>
      <footer className="site-footer">
        <span>2026 Sweetable</span>
        <Link to="/register?role=manager">For restaurants</Link>
      </footer>
      <ScrollRestoration />
    </SearchProvider>
  )
}
