import { useEffect, useRef, type ReactNode } from 'react'
import { Link, ScrollRestoration, useLocation } from 'react-router'
import './BookingShell.css'

interface Props {
  /** For the browser tab. */
  title: string
  /** Next to the logo, for example the restaurant's name. */
  name?: ReactNode
  /** On the right, for example the date and the time. */
  aside?: ReactNode
  /** "room" fills the window; "page" scrolls. */
  look: 'room' | 'page'
  children: ReactNode
}

/** The booking pages have a small header without the search, like the design. */
export function BookingShell({ title, name, aside, look, children }: Props) {
  const { pathname } = useLocation()
  const mainRef = useRef<HTMLElement>(null)

  // A new page gets the focus, unless something on it already took it.
  useEffect(() => {
    if (document.activeElement === document.body || !document.activeElement) {
      mainRef.current?.focus({ preventScroll: true })
    }
  }, [pathname])

  return (
    <div className={`booking booking-${look}`}>
      <title>{`${title} | Sweetable`}</title>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <header className="booking-header">
        <div className="booking-names">
          <Link to="/" className="logo">
            Sweetable
          </Link>
          {name && <p className="booking-restaurant">{name}</p>}
        </div>
        {aside && <div className="booking-aside">{aside}</div>}
      </header>
      <main id="main" ref={mainRef} tabIndex={-1}>
        {children}
      </main>
      <ScrollRestoration />
    </div>
  )
}
