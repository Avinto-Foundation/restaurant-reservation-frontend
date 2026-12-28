import { useEffect, useId, useState, type FormEvent } from 'react'
import { useLocation } from 'react-router'
import { restaurantsApi } from '../api/restaurants'
import { SlotDialog } from './SlotDialog'
import { formatDate, formatGuests, formatTime, MAX_GUESTS, MAX_TEXT } from './search'
import { useSearch } from './searchContext'
import './SearchBar.css'

const GUESTS = Array.from({ length: MAX_GUESTS }, (_, i) => i + 1)

/** null while loading, and "failed" when the server did not answer. */
function useCities(): string[] | 'failed' | null {
  const [cities, setCities] = useState<string[] | 'failed' | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    restaurantsApi
      .cities(controller.signal)
      .then(setCities)
      .catch(() => {
        if (!controller.signal.aborted) setCities('failed')
      })
    return () => controller.abort()
  }, [])
  return cities
}

/** City, search text, date and time, and guests. On phones it folds up. */
export function SearchBar() {
  const { search, change } = useSearch()
  const { city, text, slot } = search
  const { key } = useLocation()
  const cities = useCities()
  const boxesId = useId()
  const [isOpen, setIsOpen] = useState(false)
  const [isPickingSlot, setIsPickingSlot] = useState(false)

  // What is being typed. A new page address, for example after Back, wins.
  const [draft, setDraft] = useState(text)
  const [draftKey, setDraftKey] = useState(key)
  if (draftKey !== key) {
    setDraftKey(key)
    setDraft(text)
  }
  const typed = { text: draft.trim() }

  const known = Array.isArray(cities) ? cities : []
  // The city in a link may have other capitals, or no restaurants any more.
  const shownCity = known.find((name) => name.toLowerCase() === city.toLowerCase()) ?? city
  const options = shownCity && !known.includes(shownCity) ? [shownCity, ...known] : known

  const when = slot ? `${formatDate(slot.date)}, ${formatTime(slot.time)}` : 'Any time'

  function submit(event: FormEvent) {
    event.preventDefault()
    change(typed, { showResults: true })
  }

  return (
    <>
      <form
        role="search"
        aria-label="Restaurants"
        className={isOpen ? 'search-bar search-bar-open' : 'search-bar'}
        onSubmit={submit}
      >
        <select
          className="search-chip search-city"
          aria-label="City"
          value={shownCity}
          onChange={(e) => change({ ...typed, city: e.target.value })}
        >
          <option value="">All cities</option>
          {options.map((name) => (
            <option key={name}>{name}</option>
          ))}
          {cities === 'failed' && <option disabled>The cities could not be loaded</option>}
        </select>

        <div className="search-text">
          <input
            type="search"
            aria-label="Search restaurants, cuisines or cities"
            placeholder="Search restaurants, cuisines, etc."
            enterKeyHint="search"
            maxLength={MAX_TEXT}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <button type="submit" aria-label="Search">
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <path
                d="M16 16l5 5M18 10.5a7.5 7.5 0 1 1-15 0a7.5 7.5 0 0 1 15 0z"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>

        <button
          type="button"
          className="search-chip search-toggle"
          aria-expanded={isOpen}
          aria-controls={boxesId}
          onClick={() => setIsOpen(!isOpen)}
        >
          <span>
            {[slot ? `${when}, ${formatGuests(slot.partySize)}` : when, shownCity]
              .filter(Boolean)
              .join(', ')}
          </span>
          <span className="search-toggle-hint">{isOpen ? 'Close' : 'Change'}</span>
        </button>

        <div className="search-slot" id={boxesId}>
          <button
            type="button"
            className="search-chip"
            aria-haspopup="dialog"
            aria-label={`Date and time: ${when}`}
            onClick={() => setIsPickingSlot(true)}
          >
            {when}
          </button>
          <select
            className="search-chip"
            aria-label="Guests"
            value={slot?.partySize ?? ''}
            onChange={(e) =>
              change({ ...typed, slot: { partySize: Number(e.target.value) } })
            }
          >
            {!slot && (
              <option value="" disabled>
                Guests
              </option>
            )}
            {GUESTS.map((count) => (
              <option key={count} value={count}>
                {formatGuests(count)}
              </option>
            ))}
          </select>
        </div>
      </form>

      {isPickingSlot && (
        <SlotDialog
          onClose={() => setIsPickingSlot(false)}
          onChoose={(chosen) => {
            setIsPickingSlot(false)
            change({ ...typed, slot: chosen }, { showResults: true })
          }}
        />
      )}
    </>
  )
}
