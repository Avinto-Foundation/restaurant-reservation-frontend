import { useEffect, useMemo, useRef, useState } from 'react'
import type { TableNow } from '../api/team'
import type { FloorLayout } from '../api/types'
import { PixelSticker } from '../components/PixelSticker'
import { orbitCamera } from '../room/camera'
import { fitOrbit } from '../room/fit'
import { SceneCanvas } from '../room/SceneCanvas'
import { buildRoom, type TableState } from '../room/scene'
import { isDoubtful, isUnsure, shortState, spokenState, TABLE_SIGNS, type Doubt } from './rules'

const FROM_ABOVE = { yaw: 0, pitch: 90, distance: 46 }
const INSETS = { top: 16, right: 16, bottom: 16, left: 16 }

/** How the drawing shows each state. "held" keeps the plates on the table. */
const LOOKS: Record<TableNow['state'], TableState> = {
  free: 'available',
  reserved_soon: 'booked',
  seated: 'held',
  blocked: 'blocked',
}

interface Props {
  floor: FloorLayout
  tables: TableNow[]
  chosenId: string | null
  doubt: Doubt
  onPick: (tableId: string) => void
}

/** The floor from above. Every table is a real button with a sign and a word. */
export function StaffMap({ floor, tables, chosenId, doubt, onPick }: Props) {
  const boxRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    const observer = new ResizeObserver(() =>
      setSize({ width: box.clientWidth, height: box.clientHeight }),
    )
    observer.observe(box)
    return () => observer.disconnect()
  }, [])

  const camera = useMemo(
    () => orbitCamera(fitOrbit(FROM_ABOVE, floor, size, INSETS)),
    [floor, size],
  )
  // Building the room is slow, so only do it when a state really changes.
  const states = tables.map(({ id, state }) => `${id}=${LOOKS[state]}`).join()
  const scene = useMemo(
    () =>
      buildRoom(floor, {
        tableStates: Object.fromEntries(states.split(',').map((pair) => pair.split('='))),
      }),
    [floor, states],
  )

  const places = new Map(floor.tables.map((table) => [table.id, table]))
  const markers = tables.flatMap((now) => {
    const table = places.get(now.id)
    if (!table) return []
    return {
      id: now.id,
      at: [table.x + table.width / 2, table.y + table.height / 2, 0.8] as const,
      content: (
        <button
          type="button"
          className={`staff-tag staff-tag-${now.state} ${isDoubtful(now, doubt) ? 'is-doubtful' : ''}`}
          aria-label={spokenState(now, doubt)}
          aria-pressed={now.id === chosenId}
          onClick={() => onPick(now.id)}
        >
          {!isUnsure(now, doubt) && (
            <PixelSticker name={TABLE_SIGNS[now.state].sticker} size={16} />
          )}
          {now.number}, {shortState(now, doubt)}
        </button>
      ),
    }
  })

  return (
    <div
      className={`staff-room ${doubt === 'connection' ? 'is-old' : ''}`}
      role="group"
      aria-label={`Map of ${floor.name}`}
    >
      <div ref={boxRef}>
        <SceneCanvas scene={scene} camera={camera} markers={markers} />
      </div>
    </div>
  )
}

/** The same tables without the drawing. */
export function StaffTables({ tables, chosenId, doubt, onPick }: Omit<Props, 'floor'>) {
  return (
    <ul className="staff-tables" aria-label="Tables">
      {tables.map((now) => (
        <li key={now.id}>
          <button
            type="button"
            className={`staff-tag-${now.state} ${isDoubtful(now, doubt) ? 'is-doubtful' : ''}`}
            aria-label={spokenState(now, doubt)}
            aria-pressed={now.id === chosenId}
            onClick={() => onPick(now.id)}
          >
            {!isUnsure(now, doubt) && (
              <PixelSticker name={TABLE_SIGNS[now.state].sticker} size={20} />
            )}
            <span>
              <strong>Table {now.number}</strong>
              {shortState(now, doubt)}
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

export function StaffLegend() {
  return (
    <ul className="staff-legend" aria-label="What the signs mean">
      {Object.entries(TABLE_SIGNS).map(([state, { name, sticker }]) => (
        <li key={state} className={`staff-tag staff-tag-${state}`}>
          <PixelSticker name={sticker} size={16} />
          {name}
        </li>
      ))}
    </ul>
  )
}
