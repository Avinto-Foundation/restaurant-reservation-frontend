import { useId, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import type { FloorItem, FloorTable, TablePhoto, Zone, ZoneKind } from '../api/types'
import { Button } from '../components/Button'
import { Field } from '../components/Field'
import { RoomCanvas } from '../room/RoomCanvas'
import { seatCamera } from '../room/camera'
import { centreOf, findZone, isInsideFloor, type Point, type Size } from './geometry'
import {
  ITEM_NAMES,
  LIMITS,
  ZONE_NAMES,
  findPiece,
  updateItem,
  updateTable,
  updateZone,
  withZones,
  type AnyPiece,
  type Layout,
} from './layout'
import { NumberField } from './NumberField'
import { TablePhotos } from './TablePhotos'

interface Shared {
  layout: Layout
  floor: Size
  /** `step` joins edits of one field into one undo step. */
  onChange: (layout: Layout, step: string) => void
}

const OUTSIDE = 'Then it would be outside the floor.'

/** Where a guest looks: out of the window, at the stage, or into the room. */
function lookFrom(table: FloorTable, layout: Layout, floor: Size): Point {
  const from = centreOf(table)
  const zone = findZone(table, layout.zones)
  const nearest = (kind: FloorItem['kind']) =>
    layout.items
      .filter((item) => item.kind === kind)
      .map(centreOf)
      .sort(
        (a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y),
      )[0]
  const target =
    (zone?.kind === 'window' && nearest('window')) ||
    nearest('stage') ||
    { x: floor.width / 2, y: floor.height / 2 }
  const isHere = Math.hypot(target.x - from.x, target.y - from.y) < 0.5
  return isHere ? { x: from.x, y: from.y - 1 } : target
}

function SizeFields<T extends AnyPiece>({
  piece,
  isSquare = false,
  floor,
  onChange,
}: {
  piece: T
  isSquare?: boolean
  floor: Size
  onChange: (change: { width?: number; height?: number }) => void
}) {
  const field = (label: string, name: 'width' | 'height') => {
    const change = (value: number) =>
      isSquare ? { width: value, height: value } : { [name]: value }
    return (
      <NumberField
        label={label}
        value={piece[name]}
        min={0.1}
        max={100}
        check={(value) => (isInsideFloor({ ...piece, ...change(value) }, floor) ? '' : OUTSIDE)}
        onChange={(value) => onChange(change(value))}
      />
    )
  }
  return (
    <div className="panel-pair">
      {field(isSquare ? 'Size (m)' : 'Width (m)', 'width')}
      {!isSquare && field('Depth (m)', 'height')}
    </div>
  )
}

function TurnField<T extends FloorTable | FloorItem>({
  piece,
  floor,
  onChange,
}: {
  piece: T
  floor: Size
  onChange: (rotation: number) => void
}) {
  return (
    <NumberField
      label="Turn (degrees)"
      value={piece.rotation}
      min={0}
      max={359}
      whole
      check={(rotation) => (isInsideFloor({ ...piece, rotation }, floor) ? '' : OUTSIDE)}
      onChange={onChange}
    />
  )
}

function Features({
  features,
  onChange,
}: {
  features: string[]
  onChange: (features: string[]) => void
}) {
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  function add(event: FormEvent) {
    event.preventDefault()
    const feature = text.trim()
    if (!feature) return
    if (features.some((f) => f.toLowerCase() === feature.toLowerCase())) {
      return setError('This table already has that.')
    }
    onChange([...features, feature])
    setText('')
  }
  return (
    <div>
      <p className="panel-label">Features</p>
      {features.length > 0 && (
        <ul className="feature-list">
          {features.map((feature) => (
            <li key={feature}>
              {feature}
              <button
                type="button"
                aria-label={`Remove ${feature}`}
                onClick={() => onChange(features.filter((f) => f !== feature))}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      {features.length < LIMITS.features && (
        <form className="feature-add" onSubmit={add}>
          <Field
            label="New feature"
            maxLength={LIMITS.featureLength}
            placeholder="Quiet, sea view…"
            value={text}
            error={error || undefined}
            onChange={(event) => {
              setText(event.target.value)
              setError('')
            }}
          />
          <Button type="submit" variant="light">
            Add
          </Button>
        </form>
      )}
    </div>
  )
}

/** Empty is allowed and means the restaurant's default. */
function DepositField({
  value,
  standard,
  onChange,
}: {
  value: string | null
  standard: string
  onChange: (value: string | null) => void
}) {
  const [text, setText] = useState<string | null>(null)
  const isGood = (input: string) => input === '' || /^\d{1,8}(\.\d{1,2})?$/.test(input)
  return (
    <Field
      label="Deposit (NPR)"
      inputMode="decimal"
      hint={`Empty means your default, NPR ${Number(standard)}.`}
      value={text ?? (value === null ? '' : String(Number(value)))}
      error={text !== null && !isGood(text) ? 'Type an amount, such as 500.' : undefined}
      onChange={(event) => {
        const input = event.target.value.trim()
        setText(input)
        if (isGood(input)) onChange(input === '' ? null : Number(input).toFixed(2))
      }}
      onBlur={() => setText(null)}
    />
  )
}

interface TableProps extends Shared {
  table: FloorTable
  usedNumbers: ReadonlySet<number>
  defaultDeposit: string
}

function TableDetails({
  table,
  layout,
  floor,
  usedNumbers,
  defaultDeposit,
  onChange,
}: TableProps) {
  const set = (change: Partial<FloorTable>) =>
    onChange(updateTable(layout, table.id, change), `${table.id}:${Object.keys(change)}`)
  const zone = findZone(table, layout.zones)
  return (
    <>
      <NumberField
        label="Table number"
        value={table.number}
        min={1}
        max={LIMITS.tableNumber}
        whole
        check={(number) =>
          usedNumbers.has(number) ? `Table ${number} already exists in your restaurant.` : ''
        }
        onChange={(number) => set({ number })}
      />
      <div className="panel-pair">
        <NumberField
          label="Fewest guests"
          value={table.min_guests}
          min={1}
          max={LIMITS.guests}
          whole
          onChange={(min) =>
            set({ min_guests: min, max_guests: Math.max(min, table.max_guests) })
          }
        />
        <NumberField
          label="Most guests"
          value={table.max_guests}
          min={1}
          max={LIMITS.guests}
          whole
          onChange={(max) =>
            set({ min_guests: Math.min(max, table.min_guests), max_guests: max })
          }
        />
      </div>
      <div>
        <p className="panel-label">Area</p>
        <p className="panel-value">{zone ? zone.name : 'No area'}</p>
        <p className="small muted">Comes from where the table stands.</p>
      </div>
      <Features features={table.features} onChange={(features) => set({ features })} />
      <DepositField
        value={table.deposit}
        standard={defaultDeposit}
        onChange={(deposit) => set({ deposit })}
      />
      <label className="panel-check">
        <input
          type="checkbox"
          checked={table.is_joinable}
          onChange={(event) => set({ is_joinable: event.target.checked })}
        />
        Can be joined with another table
      </label>
      <label className="panel-check">
        <input
          type="checkbox"
          checked={table.is_premium}
          onChange={(event) => set({ is_premium: event.target.checked })}
        />
        Premium table
      </label>
      <TurnField piece={table} floor={floor} onChange={(rotation) => set({ rotation })} />
      <SizeFields
        piece={table}
        isSquare={table.shape !== 'rectangle'}
        floor={floor}
        onChange={set}
      />
    </>
  )
}

function SeatPreview({ table, layout, floor }: { table: FloorTable; layout: Layout; floor: Size }) {
  const room = useMemo(() => ({ ...floor, ...withZones(layout) }), [layout, floor])
  const camera = useMemo(() => {
    const from = centreOf(table)
    const to = lookFrom(table, layout, floor)
    return seatCamera(from.x, from.y, to.x, to.y)
  }, [table, layout, floor])
  return (
    <div>
      <div className="seat-preview">
        <RoomCanvas floor={room} view={camera} label={`The room seen from table ${table.number}`} />
      </div>
      <p className="small muted">What guests see from this table</p>
    </div>
  )
}

function ItemDetails({ item, layout, floor, onChange }: Shared & { item: FloorItem }) {
  const set = (change: Partial<FloorItem>) =>
    onChange(updateItem(layout, item.id, change), `${item.id}:${Object.keys(change)}`)
  return (
    <>
      <Field
        label="Label (optional)"
        maxLength={50}
        value={item.label}
        onChange={(event) => set({ label: event.target.value })}
      />
      <TurnField piece={item} floor={floor} onChange={(rotation) => set({ rotation })} />
      <SizeFields piece={item} floor={floor} onChange={set} />
    </>
  )
}

function ZoneDetails({ zone, layout, floor, onChange }: Shared & { zone: Zone }) {
  const id = useId()
  // The server needs a name, so an empty one stays in the field.
  const [name, setName] = useState<string | null>(null)
  const set = (change: Partial<Zone>) =>
    onChange(updateZone(layout, zone.id, change), `${zone.id}:${Object.keys(change)}`)
  return (
    <>
      <Field
        label="Name"
        maxLength={50}
        value={name ?? zone.name}
        error={name !== null && !name.trim() ? 'An area needs a name.' : undefined}
        onChange={(event) => {
          setName(event.target.value)
          if (event.target.value.trim()) set({ name: event.target.value.trim() })
        }}
        onBlur={() => setName(null)}
      />
      <div className="field">
        <label htmlFor={id}>Kind</label>
        <select
          id={id}
          className="field-control"
          value={zone.kind}
          onChange={(event) => {
            const kind = event.target.value as ZoneKind
            // Keep a name that the manager typed.
            const isStandard = Object.values(ZONE_NAMES).includes(zone.name)
            set(isStandard ? { kind, name: ZONE_NAMES[kind] } : { kind })
          }}
        >
          {Object.entries(ZONE_NAMES).map(([kind, label]) => (
            <option key={kind} value={kind}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <SizeFields piece={zone} floor={floor} onChange={set} />
      <p className="small muted">
        A terrace, balcony or waterside area across the whole front becomes a garden without walls.
      </p>
    </>
  )
}

interface Props extends Shared {
  readOnly: boolean
  selected: string[]
  problems: Record<string, string>
  usedNumbers: ReadonlySet<number>
  defaultDeposit: string
  photos: Record<string, TablePhoto[]>
  isSavedTable: (id: string) => boolean
  onAddPhoto: (tableId: string, file: File) => Promise<void>
  onDeletePhoto: (tableId: string, photoId: number) => Promise<void>
  /** Duplicate and delete, for one or more pieces. */
  actions: ReactNode
  /** Shown when nothing is selected. */
  children: ReactNode
}

export function DetailsPanel({
  readOnly,
  selected,
  problems,
  usedNumbers,
  defaultDeposit,
  photos,
  isSavedTable,
  onAddPhoto,
  onDeletePhoto,
  actions,
  children,
  ...shared
}: Props) {
  if (!selected.length) return children
  if (selected.length > 1) {
    return (
      <>
        <h2>{selected.length} pieces</h2>
        <p>Drag one of them to move them together.</p>
        {!readOnly && actions}
      </>
    )
  }
  const piece = findPiece(shared.layout, selected[0])
  if (!piece) return children
  const { id } = piece.value
  const title =
    piece.type === 'table'
      ? `Table ${piece.value.number}`
      : piece.type === 'zone'
        ? 'Area'
        : ITEM_NAMES[piece.value.kind]
  return (
    <>
      <h2>{title}</h2>
      {problems[id] && (
        <p className="field-error" role="alert">
          {problems[id]}
        </p>
      )}
      {/* The key gives every piece its own fresh fields. */}
      <fieldset key={id} className="panel-fields" disabled={readOnly}>
        <legend className="visually-hidden">Details</legend>
        {piece.type === 'table' && (
          <TableDetails
            table={piece.value}
            usedNumbers={usedNumbers}
            defaultDeposit={defaultDeposit}
            {...shared}
          />
        )}
        {piece.type === 'item' && <ItemDetails item={piece.value} {...shared} />}
        {piece.type === 'zone' && <ZoneDetails zone={piece.value} {...shared} />}
      </fieldset>
      {piece.type === 'table' && (
        <>
          <TablePhotos
            key={`photos-${id}`}
            photos={photos[id] ?? []}
            isSaved={isSavedTable(id)}
            onAdd={(file) => onAddPhoto(id, file)}
            onDelete={(photoId) => onDeletePhoto(id, photoId)}
          />
          <SeatPreview table={piece.value} layout={shared.layout} floor={shared.floor} />
        </>
      )}
      {!readOnly && actions}
    </>
  )
}
