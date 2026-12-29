import { useState } from 'react'
import type { FloorLayout, ZoneKind } from '../api/types'
import { PixelSticker } from '../components/PixelSticker'
import { AREAS, isPickable, STATE_STICKERS, type Filters, type TableInfo } from './tables'
import type { View } from './tableStep'
import './notes.css'

// The controls around the table map. Booking and changing a booking share them.

const VIEWS: { value: View; name: string }[] = [
  { value: 'plan', name: 'Plan' },
  { value: '3d', name: '3D' },
  { value: 'list', name: 'List' },
]

export function ViewSwitch({ view, onChange }: { view: View; onChange: (view: View) => void }) {
  return (
    <div className="segments" role="group" aria-label="How to see the tables">
      {VIEWS.map(({ value, name }) => (
        <button
          key={value}
          type="button"
          aria-pressed={view === value}
          onClick={() => onChange(value)}
        >
          {name}
        </button>
      ))}
    </div>
  )
}

/** Only the areas and features that this restaurant has. */
export function TableFilters({ tables, filters, onChange }: {
  tables: TableInfo[]
  filters: Filters
  onChange: (filters: Filters) => void
}) {
  const areas = [...new Set(tables.flatMap(({ zone }) => zone?.kind ?? []))]
  const features = [...new Set(tables.flatMap(({ table }) => table.features))].sort()
  const setArea = (area: ZoneKind | null) => onChange({ ...filters, area })
  return (
    <>
      <div role="group" aria-label="Area">
        <p className="tables-label" aria-hidden="true">
          Area
        </p>
        <div className="tables-areas">
          <button type="button" aria-pressed={!filters.area} onClick={() => setArea(null)}>
            All
          </button>
          {areas.map((kind) => (
            <button
              key={kind}
              type="button"
              aria-pressed={filters.area === kind}
              onClick={() => setArea(kind)}
            >
              <PixelSticker name={AREAS[kind].sticker} size={19} />
              {AREAS[kind].name}
            </button>
          ))}
        </div>
      </div>
      {features.length > 0 && (
        <div className="tables-feature">
          <label htmlFor="feature" className="tables-label">
            Feature
          </label>
          <select
            id="feature"
            className="field-control"
            value={filters.feature ?? ''}
            onChange={(e) => onChange({ ...filters, feature: e.target.value || null })}
          >
            <option value="">Any</option>
            {features.map((feature) => (
              <option key={feature}>{feature}</option>
            ))}
          </select>
        </div>
      )}
    </>
  )
}

/**
 * How many tables are free. Other guests change the number all the time, so it
 * is only spoken when `about` changes: after something that this guest did.
 */
export function TablesCount({ text, about }: { text: string; about: string }) {
  const [spoken, setSpoken] = useState({ text, about })
  if (spoken.about !== about) setSpoken({ text, about })
  return (
    <>
      <p className="tables-count">{text}</p>
      <p role="status" className="visually-hidden">
        {spoken.text}
      </p>
    </>
  )
}

/** The server cannot see which tables are on hold. */
export function PausedNote() {
  return (
    <div className="note note-problem" role="alert">
      <PixelSticker name="held" size={26} />
      <div>
        <p>
          <strong>We cannot see the free tables right now.</strong>
        </p>
        <p>This page shows them again by itself as soon as we can.</p>
      </div>
    </div>
  )
}

export function FloorTabs({ floors, floorId, tables, isKnown, onChange }: {
  floors: FloorLayout[]
  floorId: number
  tables: TableInfo[]
  /** We know which tables are free. */
  isKnown: boolean
  onChange: (floorId: number) => void
}) {
  return (
    <div className="tables-floors" role="group" aria-label="Floor">
      {floors.map(({ id, name }) => {
        const free = tables.filter((info) => info.floor.id === id && isPickable(info)).length
        return (
          <button key={id} type="button" aria-pressed={id === floorId} onClick={() => onChange(id)}>
            {name}
            {isKnown && `, ${free} free`}
          </button>
        )
      })}
    </div>
  )
}

export function TableLegend({ hasOwn = false }: { hasOwn?: boolean }) {
  return (
    <ul className="tables-legend" aria-label="What the signs mean">
      {(['available', 'held', 'booked', 'unsuitable'] as const).map((state) => (
        <li key={state}>
          <PixelSticker name={STATE_STICKERS[state]} size={18} />
          {{ available: 'Free', held: 'On hold', booked: 'Booked', unsuitable: 'Wrong size' }[state]}
        </li>
      ))}
      {hasOwn && (
        <li>
          <PixelSticker name={STATE_STICKERS.own} size={18} />
          Your table
        </li>
      )}
    </ul>
  )
}
