import { memo, useRef, useState } from 'react'
import { SceneCanvas } from '../room/SceneCanvas'
import { buildRoom } from '../room/scene'
import { CATALOG, TRAY_SPOT, createPiece, trayCamera, type CatalogEntry } from './catalog'
import { pieceName, piecesOf, type Layout } from './layout'

/** A small picture of each piece, made once with the real room code. */
const PICTURES = CATALOG.map((entry) => ({
  entry,
  camera: trayCamera(entry),
  scene: buildRoom(
    { width: 0, height: 0, ...createPiece(entry, TRAY_SPOT, new Set()) },
    { shell: false },
  ),
}))

interface TrayProps {
  /** Enter, Space or a click. */
  onAdd: (entry: CatalogEntry) => void
  onDragStart: (entry: CatalogEntry) => void
}

const Furniture = memo(function Furniture({ onAdd, onDragStart }: TrayProps) {
  const start = useRef({ x: 0, y: 0 })
  return (
    <>
      <p className="small muted">Drag a piece onto the floor, or press Enter to add it.</p>
      <ul className="tray">
        {PICTURES.map(({ entry, camera, scene }) => (
          <li key={entry.key}>
            <button
              type="button"
              className="tray-piece"
              onPointerDown={(event) => {
                if (event.button !== 0) return
                start.current = { x: event.clientX, y: event.clientY }
                onDragStart(entry)
              }}
              onClick={(event) => {
                const { x, y } = start.current
                const isKeyboard = event.detail === 0
                // Dragged away and back again: the manager changed their mind.
                const isClick = Math.hypot(event.clientX - x, event.clientY - y) < 5
                if (isKeyboard || isClick) onAdd(entry)
              }}
            >
              <span className="tray-picture">
                {entry.key === 'area' ? (
                  <span className="tray-area" />
                ) : (
                  <SceneCanvas scene={scene} camera={camera} />
                )}
              </span>
              {entry.name}
            </button>
          </li>
        ))}
      </ul>
    </>
  )
})

interface Props extends TrayProps {
  layout: Layout | null
  readOnly: boolean
  selected: string[]
  problems: Record<string, string>
  onSelect: (ids: string[]) => void
}

export function LeftPanel({
  layout,
  readOnly,
  selected,
  problems,
  onSelect,
  onAdd,
  onDragStart,
}: Props) {
  const [tab, setTab] = useState<'furniture' | 'pieces'>('furniture')
  const isList = readOnly || tab === 'pieces'
  const pieces = layout ? piecesOf(layout) : []
  return (
    <>
      {!readOnly && (
        <div className="panel-tabs">
          <button type="button" aria-pressed={!isList} onClick={() => setTab('furniture')}>
            Furniture
          </button>
          <button type="button" aria-pressed={isList} onClick={() => setTab('pieces')}>
            On this floor
          </button>
        </div>
      )}
      {!isList && <Furniture onAdd={onAdd} onDragStart={onDragStart} />}
      {isList && (
        <>
          <p className="small muted">
            {readOnly
              ? 'Choose a table to see its details.'
              : 'Arrow keys move, R turns, Delete removes. Shift-click selects several.'}
          </p>
          {!pieces.length && <p>Nothing is on this floor yet.</p>}
          <ul className="piece-list">
            {pieces.map((piece) => {
              const { id } = piece.value
              const isOn = selected.includes(id)
              return (
                <li key={id}>
                  <button
                    type="button"
                    aria-pressed={isOn}
                    onClick={(event) => {
                      if (!event.shiftKey && !event.ctrlKey) return onSelect([id])
                      onSelect(isOn ? selected.filter((other) => other !== id) : [...selected, id])
                    }}
                  >
                    {pieceName(piece)}
                    {problems[id] && <span className="piece-problem">{problems[id]}</span>}
                  </button>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </>
  )
}
