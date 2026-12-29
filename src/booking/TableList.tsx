import { Button } from '../components/Button'
import { PixelSticker } from '../components/PixelSticker'
import { AREAS, depositText, isPickable, STATE_STICKERS, stateName, type TableInfo } from './tables'
import { formatSeats } from './visit'

interface Props {
  tables: TableInfo[]
  partySize: number
  /** null does not show deposits: a change of a booking never costs more. */
  currency: string | null
  /** The table id or "any" that we are asking for right now. */
  picking: string | null
  onPick: (tableId: string) => void
}

/** The same tables as on the map, as a list. */
export function TableList({ tables, partySize, currency, picking, onPick }: Props) {
  if (tables.length === 0) return <p className="table-list-empty">No table fits these filters.</p>
  return (
    <ul className="table-list">
      {tables.map((info) => {
        const { table, zone, state, deposit } = info
        const details = [zone?.name, formatSeats(table), ...table.features].filter(Boolean)
        return (
          <li key={table.id}>
            <PixelSticker name={AREAS[zone?.kind ?? 'other'].sticker} size={40} />
            <div>
              <h3>Table {table.number}</h3>
              <p className="small">{details.join(', ')}</p>
              {currency && <p className="small">{depositText(deposit, currency)}</p>}
              {state === 'own' && <p className="small">Your table now</p>}
            </div>
            {isPickable(info) || table.id === picking ? (
              <Button
                aria-label={`Pick table ${table.number}`}
                busy={picking !== null}
                onClick={() => onPick(table.id)}
              >
                {table.id === picking ? 'Holding…' : 'Pick'}
              </Button>
            ) : (
              <span key={state} className="table-list-state">
                {state !== 'unknown' && <PixelSticker name={STATE_STICKERS[state]} size={18} />}
                {stateName(info, partySize)}
              </span>
            )}
          </li>
        )
      })}
    </ul>
  )
}
