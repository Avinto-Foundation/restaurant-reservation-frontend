import type { FloorTable } from '../api/types'

/** Small photos of a table. Each one opens in full size. */
export function TablePhotos({ table }: { table: Pick<FloorTable, 'number' | 'photos'> }) {
  if (table.photos.length === 0) return null
  return (
    <ul className="seat-photos" aria-label={`Photos of table ${table.number}`}>
      {table.photos.map((photo, i) => (
        <li key={photo.id}>
          <a href={photo.image} target="_blank" rel="noreferrer">
            <img
              src={photo.image}
              alt={`Table ${table.number}, photo ${i + 1} (opens in a new tab)`}
            />
          </a>
        </li>
      ))}
    </ul>
  )
}
