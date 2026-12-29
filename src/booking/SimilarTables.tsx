import type { BookableTable } from '../api/bookings'
import { ButtonLink } from '../components/Button'
import { findTable, type Place } from './place'
import { formatSeats } from './visit'
import './notes.css'

interface Props {
  message: string
  tables: BookableTable[]
  place: Place
  pathFor: (tableId: string) => string
}

/** The table was taken by somebody else. These are the most similar free ones. */
export function SimilarTables({ message, tables, place, pathFor }: Props) {
  return (
    <div className="note note-problem" role="alert">
      <div>
        <p>
          <strong>{message}</strong>
        </p>
        {tables.length > 0 ? (
          <>
            <p>These free tables are similar:</p>
            <ul className="similar-tables">
              {tables.map((table) => (
                <li key={table.id}>
                  <ButtonLink to={pathFor(table.id)}>
                    Table {table.number}:{' '}
                    {[findTable(place, table.id)?.zone?.name, formatSeats(table)]
                      .filter(Boolean)
                      .join(', ')}
                  </ButtonLink>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p>No other table is free then. Please choose another time.</p>
        )}
      </div>
    </div>
  )
}
