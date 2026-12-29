import { useId, useState } from 'react'
import { Field } from '../components/Field'
import {
  addDays,
  formatGuests,
  isBookableDate,
  MAX_DAYS_AHEAD,
  MAX_GUESTS,
  today,
} from '../search/search'
import type { Visit } from './visit'
import './StartTimes.css'

const GUESTS = Array.from({ length: MAX_GUESTS }, (_, i) => i + 1)

interface Props {
  visit: Visit
  timezone: string
  onChange: (next: Partial<Visit>) => void
}

/** The date and the number of guests. */
export function VisitFields({ visit, timezone, onChange }: Props) {
  const guestsId = useId()
  // While somebody types, the date can be incomplete. Only a good one counts.
  const [draft, setDraft] = useState(visit.date)
  const [shown, setShown] = useState(visit.date)
  if (shown !== visit.date) {
    setShown(visit.date)
    setDraft(visit.date)
  }
  const first = today(timezone)
  return (
    <div className="visit-fields">
      <Field
        label="Date"
        type="date"
        min={first}
        max={addDays(first, MAX_DAYS_AHEAD)}
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value)
          if (isBookableDate(e.target.value, timezone)) onChange({ date: e.target.value })
        }}
        onBlur={() => setDraft(visit.date)}
      />
      <div className="field">
        <label htmlFor={guestsId}>Guests</label>
        <select
          id={guestsId}
          className="field-control"
          value={visit.partySize}
          onChange={(e) => onChange({ partySize: Number(e.target.value) })}
        >
          {GUESTS.map((count) => (
            <option key={count} value={count}>
              {formatGuests(count)}
            </option>
          ))}
        </select>
      </div>
    </div>
  )
}
