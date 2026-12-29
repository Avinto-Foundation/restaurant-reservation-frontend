import { useEffect, useRef, useState } from 'react'
import type { ApiError } from '../api/errors'
import { Button } from '../components/Button'
import { PixelSticker } from '../components/PixelSticker'
import { isTemporary } from './problems'
import { TablePhotos } from './TablePhotos'
import { AREAS, depositText, stateName, type TableInfo } from './tables'
import { TryAgain } from './TryAgain'
import { formatSeats } from './visit'

interface Props {
  info: TableInfo
  partySize: number
  currency: string
  /** The table id or "any" that we are asking for right now. */
  picking: string | null
  /** We could not hold a table, or we do not know which ones are free. */
  error: ApiError | null
  /** The server cannot see the holds now. */
  isPaused: boolean
  onRetry: () => void
  onSit: () => void
  onAny: () => void
  onClose: () => void
}

/**
 * Phones: a tap on a table only shows this card. Nothing is held before the
 * guest presses "Sit here", so moving the map cannot hold a table by accident.
 */
export function TablePreview({
  info, partySize, currency, picking, error, isPaused, onRetry, onSit, onAny, onClose,
}: Props) {
  const { table, zone, floor, state, deposit } = info
  const titleRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => titleRef.current?.focus({ preventScroll: true }), [table.id])
  const isFree = state === 'available' || picking === table.id
  // It was taken while the guest looked at it. Then it is news when it is free.
  const [wasTaken, setWasTaken] = useState(false)
  if (!isFree && state !== 'unknown' && !wasTaken) setWasTaken(true)

  return (
    <section
      className="card table-preview"
      aria-label={`Table ${table.number}`}
      onKeyDown={(event) => event.key === 'Escape' && onClose()}
    >
      <div className="seat-title">
        <h2 ref={titleRef} tabIndex={-1}>
          Table {table.number}
        </h2>
        <strong>{depositText(deposit, currency)}</strong>
        <button type="button" className="table-preview-close" aria-label="Close" onClick={onClose}>
          ×
        </button>
      </div>
      <p className="table-preview-place">
        <PixelSticker name={AREAS[zone?.kind ?? 'other'].sticker} size={24} />
        {[zone?.name, floor.name, formatSeats(table)].filter(Boolean).join(', ')}
      </p>
      {table.features.length > 0 && <p>{table.features.join(', ')}</p>}
      <TablePhotos table={table} />
      {error &&
        (isTemporary(error) ? (
          <TryAgain error={error} onRetry={onRetry} busy={picking !== null} />
        ) : (
          <p role="alert" className="note note-problem">
            {Object.values(error.fields)[0] ?? error.message}
          </p>
        ))}
      {/* Always here, so that a screen reader speaks when the text changes. */}
      <div role="status">
        {!error && !isFree && (
          <p className="note">
            {state === 'unknown'
              ? isPaused
                ? 'We cannot see right now if this table is free.'
                : 'We are checking if this table is free…'
              : `Table ${table.number} is not free any more (${stateName(info, partySize).toLowerCase()}). Please choose another one.`}
          </p>
        )}
        {!error && isFree && wasTaken && !picking && (
          <p className="note">Table {table.number} is free again.</p>
        )}
      </div>
      <div className="table-preview-buttons">
        <Button busy={picking !== null} disabled={!isFree} onClick={onSit}>
          {picking === table.id ? 'Holding…' : 'Sit here'}
        </Button>
        <Button variant="light" busy={picking !== null} onClick={onAny}>
          {picking === 'any' ? 'Holding…' : 'Any table'}
        </Button>
      </div>
    </section>
  )
}
