import { useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { mixOrbits, orbitCamera } from '../room/camera'
import { drawScene } from '../room/draw'
import { ease, useAnimatedNumber } from '../room/motion'
import { buildRoom } from '../room/scene'
import {
  angleTo,
  boundsOfAll,
  isInsideFloor,
  moveBox,
  resizeBox,
  snapMove,
  type Handle,
  type Point,
  type Size,
} from './geometry'
import { pieceAt } from './hitTest'
import {
  changePieces,
  filterPieces,
  findPiece,
  joinLayouts,
  piecesOf,
  withZones,
  type Layout,
} from './layout'
import { scaleScene, usePop, type Pop } from './motion'
import {
  drawGrid,
  drawHandles,
  drawProblem,
  drawSelection,
  drawSpot,
  drawTableNumbers,
  drawZone,
  handleAt,
  keepsSquare,
} from './overlay'
import {
  PANELS,
  START_TURN,
  fitView,
  planOrbit,
  roomOrbit,
  toFloor,
  turnBy,
  zoomAt,
  zoomTurn,
  type PlanView,
} from './view'

/** What the pointer is doing right now. */
type Drag =
  | { type: 'pan'; from: Point; view: PlanView; moved: boolean }
  | { type: 'turn'; last: Point }
  | {
      type: 'move' | 'resize' | 'rotate'
      ids: string[]
      handle?: Handle
      from: Point
      /** The layout as it would be. null until the pointer really moves. */
      preview: Layout | null
      isAllowed: boolean
    }

interface Props {
  layout: Layout
  floor: Size
  is3D: boolean
  readOnly: boolean
  selected: string[]
  problems: Record<string, string>
  pop: Pop | null
  /** A new piece that is being dragged from the tray. */
  incoming: Layout | null
  /** Pixels on the right that a card covers in 3D. */
  covered: number
  onSelect: (ids: string[]) => void
  onChange: (layout: Layout, placed: string[]) => void
  /** The tray piece was dropped: on a good place, or null. */
  onDrop: (piece: Layout | null) => void
  onMessage: (message: string) => void
  /** Buttons to show before the zoom buttons. */
  tools: ReactNode
}

const NO_PIECES: Layout = { zones: [], tables: [], items: [] }

export function EditorCanvas({
  layout,
  floor,
  is3D,
  readOnly,
  selected,
  problems,
  pop,
  incoming,
  covered,
  onSelect,
  onChange,
  onDrop,
  onMessage,
  tools,
}: Props) {
  const boxRef = useRef<HTMLDivElement>(null)
  const roomRef = useRef<HTMLCanvasElement>(null)
  const topRef = useRef<HTMLCanvasElement>(null)
  const [full, setFull] = useState<Size>({ width: 0, height: 0 })
  // The part between the panels. The plan and the pointer only use this part.
  const size = useMemo(
    () => ({ width: Math.max(0, full.width - PANELS.left - PANELS.right), height: full.height }),
    [full],
  )
  // null means "fit to screen", so the plan also fits after a resize.
  const [ownView, setOwnView] = useState<PlanView | null>(null)
  const [turn, setTurn] = useState(START_TURN)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [cursor, setCursor] = useState('grab')
  const [incomingAt, setIncomingAt] = useState<{ point: Point; alt: boolean } | null>(null)

  const fit = useMemo(() => fitView(floor, size), [floor, size])
  const view = ownView ?? fit
  const progress = useAnimatedNumber(is3D ? 1 : 0, 700)
  const isPlan = progress === 0 && !is3D
  const popSize = usePop(pop)

  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    const observer = new ResizeObserver(() =>
      setFull({ width: box.clientWidth, height: box.clientHeight }),
    )
    observer.observe(box)
    return () => observer.disconnect()
  }, [])

  // The browser only lets us stop scrolling with a listener like this one.
  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const lines = event.deltaMode === 1 ? event.deltaY * 30 : event.deltaY
      const factor = Math.exp(-lines * 0.0015)
      if (is3D) return setTurn((old) => zoomTurn(old, factor))
      const rect = box.getBoundingClientRect()
      const pointer = { x: event.clientX - rect.left - PANELS.left, y: event.clientY - rect.top }
      setOwnView((old) => zoomAt(old ?? fit, size, pointer, factor, fit.scale))
    }
    box.addEventListener('wheel', onWheel, { passive: false })
    return () => box.removeEventListener('wheel', onWheel)
  }, [is3D, fit, size])

  // During a drag no shortcut may change the floor. Escape stops the drag.
  const isDragging = drag !== null
  useEffect(() => {
    if (!isDragging) return
    const stop = (event: KeyboardEvent) => {
      event.stopPropagation()
      event.preventDefault() // Alt would open the browser menu.
      if (event.key === 'Escape') setDrag(null)
    }
    window.addEventListener('keydown', stop, true)
    window.addEventListener('keyup', stop, true)
    return () => {
      window.removeEventListener('keydown', stop, true)
      window.removeEventListener('keyup', stop, true)
    }
  }, [isDragging])

  /** The tray piece at the pointer, on the grid. */
  const ghost = useMemo(() => {
    if (!incoming || !incomingAt) return null
    const { point, alt } = incomingAt
    const isOver =
      point.x >= 0 && point.y >= 0 && point.x <= size.width && point.y <= size.height
    if (!isOver) return null
    const boxes = piecesOf(incoming).map((p) => p.value)
    const b = boundsOfAll(boxes)
    const at = toFloor(view, size, point)
    const wanted = { x: at.x - (b.left + b.right) / 2, y: at.y - (b.top + b.bottom) / 2 }
    const step = alt ? wanted : snapMove(boxes, wanted.x, wanted.y, floor)
    const moved = changePieces(incoming, boxes.map((p) => p.id), (p) => moveBox(p, step.x, step.y))
    return {
      layout: moved,
      isAllowed: piecesOf(moved).every((p) => isInsideFloor(p.value, floor)),
    }
  }, [incoming, incomingAt, view, size, floor])

  useEffect(() => {
    if (!incoming) return
    const pointer = (event: globalThis.PointerEvent | globalThis.DragEvent) => {
      const rect = boxRef.current!.getBoundingClientRect()
      return { x: event.clientX - rect.left - PANELS.left, y: event.clientY - rect.top }
    }
    const move = (event: globalThis.PointerEvent) =>
      setIncomingAt({ point: pointer(event), alt: event.altKey })
    const finish = (piece: Layout | null) => {
      setIncomingAt(null)
      onDrop(piece)
    }
    const up = () => {
      if (ghost && !ghost.isAllowed) onMessage('That is outside the floor. Try again further in.')
      finish(ghost?.isAllowed ? ghost.layout : null)
    }
    const cancel = () => finish(null)
    const key = (event: KeyboardEvent) => {
      event.stopPropagation()
      event.preventDefault()
      if (event.key === 'Escape') cancel()
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('keydown', key, true)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('keydown', key, true)
    }
  }, [incoming, ghost, onDrop, onMessage])

  /* ---------- Drawing ---------- */

  const preview = drag && 'preview' in drag ? drag.preview : null
  const movingIds = useMemo(
    () => (preview && drag && 'ids' in drag ? drag.ids : popSize !== null && pop ? pop.ids : []),
    [preview, drag, popSize, pop],
  )
  // Join, so that the big picture is not built again for every mouse move.
  const hiddenKey = isPlan ? movingIds.join() : ''

  // Bottom canvas: the whole room, without the pieces that are moving.
  const roomScene = useMemo(() => {
    const hidden = new Set(hiddenKey.split(','))
    const still = hiddenKey ? filterPieces(withZones(layout), (id) => !hidden.has(id)) : withZones(layout)
    // Areas stay: they give the tables their colour and make the garden.
    return buildRoom({ ...floor, ...still, zones: layout.zones })
  }, [layout, floor, hiddenKey])

  const camera = useMemo(
    () =>
      orbitCamera(
        mixOrbits(planOrbit(view, floor, full), roomOrbit(turn, floor, covered, full), ease(progress)),
      ),
    [view, floor, full, turn, covered, progress],
  )

  useEffect(() => {
    if (roomRef.current) drawScene(roomRef.current, roomScene, camera, full.width, full.height)
  }, [roomScene, camera, full])

  // Top canvas: moving pieces, areas, grid, handles.
  useEffect(() => {
    const canvas = topRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return
    const shown = preview ?? layout
    const moving = isPlan
      ? ghost
        ? ghost.layout
        : filterPieces(withZones(shown), (id) => movingIds.includes(id))
      : NO_PIECES
    let scene = buildRoom(
      { ...floor, ...moving, zones: [...shown.zones, ...moving.zones] },
      { shell: false },
    )
    if (popSize !== null && !preview && !ghost && piecesOf(moving).length) {
      const b = boundsOfAll(piecesOf(moving).map((p) => p.value))
      scene = scaleScene(scene, { x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 }, popSize)
    }
    drawScene(canvas, scene, camera, full.width, full.height)
    if (!isPlan || !size.width) return
    context.translate(PANELS.left, 0)

    const d = { context, view, canvas: size }
    for (const zone of shown.zones) drawZone(d, zone)
    if (preview || ghost) drawGrid(d, floor)
    drawTableNumbers(d, ghost ? joinLayouts(shown, ghost.layout) : shown)
    for (const { value } of piecesOf(shown)) {
      if (problems[value.id]) drawProblem(d, value)
    }
    for (const piece of piecesOf(ghost?.layout ?? NO_PIECES)) {
      drawSpot(d, piece.value, ghost!.isAllowed)
    }
    for (const id of selected) {
      const piece = findPiece(shown, id)
      if (!piece) continue
      if (preview) drawSpot(d, piece.value, isInsideFloor(piece.value, floor))
      else drawSelection(d, piece.value)
      if (selected.length === 1 && !readOnly && !preview) drawHandles(d, piece)
    }
  }, [
    layout, preview, ghost, movingIds, popSize, camera, full, size, isPlan, view, floor, selected, problems, readOnly,
  ])

  /* ---------- Pointer ---------- */

  function pointerOf(event: PointerEvent): Point {
    const rect = boxRef.current!.getBoundingClientRect()
    return { x: event.clientX - rect.left - PANELS.left, y: event.clientY - rect.top }
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button > 1 || drag) return
    event.currentTarget.setPointerCapture(event.pointerId)
    const pointer = pointerOf(event)
    if (is3D) return setDrag({ type: 'turn', last: pointer })
    if (!isPlan) return
    const pan: Drag = { type: 'pan', from: pointer, view, moved: false }
    if (event.button === 1) {
      event.preventDefault()
      return setDrag(pan)
    }

    const only = selected.length === 1 ? findPiece(layout, selected[0]) : undefined
    const hit = only && !readOnly ? handleAt(only, view, size, pointer) : null
    const change = { from: pointer, preview: null, isAllowed: true }
    if (hit?.type === 'rotate') return setDrag({ type: 'rotate', ids: selected, ...change })
    if (hit) return setDrag({ type: 'resize', ids: selected, handle: hit.handle, ...change })

    const piece = pieceAt(layout, view, size, pointer, selected)
    if (!piece) return setDrag(pan)
    const id = piece.value.id
    const isSelected = selected.includes(id)
    let ids = isSelected ? selected : [id]
    if (event.shiftKey) {
      ids = isSelected ? selected.filter((other) => other !== id) : [...selected, id]
    }
    onSelect(ids)
    if (!readOnly && ids.includes(id)) setDrag({ type: 'move', ids, ...change })
  }

  function onPointerMove(event: PointerEvent) {
    const pointer = pointerOf(event)
    if (!drag) {
      if (!isPlan) return
      const only = selected.length === 1 ? findPiece(layout, selected[0]) : undefined
      const hit = only && !readOnly && handleAt(only, view, size, pointer)
      if (hit) setCursor(hit.type === 'rotate' ? 'alias' : 'nwse-resize')
      else setCursor(pieceAt(layout, view, size, pointer, selected) ? 'pointer' : 'grab')
      return
    }
    if (drag.type === 'turn') {
      setTurn((old) => turnBy(old, (drag.last.x - pointer.x) * 0.35, (pointer.y - drag.last.y) * 0.25))
      return setDrag({ type: 'turn', last: pointer })
    }
    const dx = pointer.x - drag.from.x
    const dy = pointer.y - drag.from.y
    const isStill = Math.hypot(dx, dy) < 4 // A shaky click is not a drag.
    if (drag.type === 'pan') {
      if (isStill && !drag.moved) return
      const { scale, x, y } = drag.view
      setOwnView({ scale, x: x - dx / scale, y: y - dy / scale })
      return setDrag({ ...drag, moved: true })
    }
    if (isStill && !drag.preview) return

    const snap = !event.altKey
    const point = toFloor(view, size, pointer)
    let next: Layout
    if (drag.type === 'move') {
      const boxes = drag.ids.flatMap((id) => findPiece(layout, id)?.value ?? [])
      const raw = { x: dx / view.scale, y: dy / view.scale }
      const step = snap ? snapMove(boxes, raw.x, raw.y, floor) : raw
      next = changePieces(layout, drag.ids, (p) => moveBox(p, step.x, step.y))
    } else {
      const piece = findPiece(layout, drag.ids[0])
      if (!piece) return
      const { handle } = drag
      next = changePieces(layout, drag.ids, (p) =>
        handle
          ? resizeBox(p, handle, point, { snap, keepSquare: keepsSquare(piece) })
          : { ...p, rotation: angleTo(p, point, snap) },
      )
    }
    const isAllowed = drag.ids.every((id) => {
      const piece = findPiece(next, id)
      return !piece || isInsideFloor(piece.value, floor)
    })
    setDrag({ ...drag, preview: next, isAllowed })
  }

  function onPointerUp() {
    if (!drag) return
    setDrag(null)
    if (drag.type === 'pan' && !drag.moved) onSelect([])
    if (!('preview' in drag) || !drag.preview) return
    if (drag.isAllowed) onChange(drag.preview, drag.ids)
    else onMessage('That is outside the floor, so it went back.')
  }

  const percent = Math.round((view.scale / fit.scale) * 100)
  const zoomBy = (factor: number) => {
    if (is3D) return setTurn((old) => zoomTurn(old, factor))
    const middle = { x: size.width / 2, y: size.height / 2 }
    setOwnView(zoomAt(view, size, middle, factor, fit.scale))
  }

  return (
    <div className="editor-stage">
      <div
        ref={boxRef}
        className="editor-canvas"
        style={{ cursor: isDragging ? 'grabbing' : is3D ? 'grab' : cursor }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => setDrag(null)}
      >
        <canvas
          ref={roomRef}
          role="img"
          aria-label={`${is3D ? '3D view' : 'Plan'} with ${layout.tables.length} tables. Use the list of pieces to select them with the keyboard.`}
        />
        <canvas ref={topRef} aria-hidden="true" />
      </div>
      {is3D && <p className="editor-hint">Drag to turn the room</p>}
      <div className="editor-tools" role="toolbar" aria-label="Edit and view">
        {!is3D && tools}
        {is3D && (
          <>
            <button type="button" onClick={() => setTurn((old) => turnBy(old, -15, 0))}>
              Turn left
            </button>
            <button type="button" onClick={() => setTurn((old) => turnBy(old, 15, 0))}>
              Turn right
            </button>
          </>
        )}
        <button type="button" aria-label="Zoom out" onClick={() => zoomBy(1 / 1.25)}>
          −
        </button>
        <span className="editor-zoom">{is3D ? Math.round(turn.zoom * 100) : percent}%</span>
        <button type="button" aria-label="Zoom in" onClick={() => zoomBy(1.25)}>
          +
        </button>
        <button
          type="button"
          onClick={() => {
            setOwnView(null)
            setTurn(START_TURN)
          }}
        >
          Fit
        </button>
        {!is3D && !readOnly && (
          <span className="editor-grid-note" title="Hold Alt to place freely">
            Grid 0.5 m
          </span>
        )}
      </div>
    </div>
  )
}
