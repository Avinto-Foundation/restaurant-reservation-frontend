import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { Link, useBlocker } from 'react-router'
import { Button, ButtonLink } from '../components/Button'
import { Chip } from '../components/Chip'
import { Dialog } from '../components/Dialog'
import { FormAlert } from '../components/FormAlert'
import { MessagePage } from '../components/MessagePage'
import { createPiece, placeInMiddle, type CatalogEntry } from '../editor/catalog'
import { copyPieces, makeCopies } from '../editor/clipboard'
import { DetailsPanel } from '../editor/DetailsPanel'
import { EditorCanvas } from '../editor/EditorCanvas'
import { FloorDialog } from '../editor/FloorDialog'
import { isInsideFloor, moveBox, normalizeAngle } from '../editor/geometry'
import { commit, redo, undo } from '../editor/history'
import {
  LIMITS,
  changePieces,
  countPieces,
  filterPieces,
  joinLayouts,
  piecesOf,
  type Layout,
} from '../editor/layout'
import type { Pop } from '../editor/motion'
import { PublishCard } from '../editor/PublishCard'
import { commandOf } from '../editor/shortcuts'
import {
  changeDraft,
  currentDraft,
  isDirty,
  pieceProblems,
  usedNumbers,
  type EditorState,
} from '../editor/state'
import { LeftPanel } from '../editor/Tray'
import { useLayoutEditor, type LayoutEditor } from '../editor/useLayoutEditor'
import { wantsLessMotion } from '../room/motion'
import './LayoutEditorPage.css'

const WIDE = window.matchMedia('(min-width: 1280px)')

function useIsWide() {
  return useSyncExternalStore(
    (listen) => {
      WIDE.addEventListener('change', listen)
      return () => WIDE.removeEventListener('change', listen)
    },
    () => WIDE.matches,
  )
}

type OpenDialog = 'add' | 'settings' | 'copy' | 'delete' | 'overwrite' | null

function Editor({ editor, state }: { editor: LayoutEditor; state: EditorState }) {
  const { change, save, busy, notice, setNotice, conflictId, setConflictId } = editor
  const [is3D, setIs3D] = useState(false)
  const [isPublishing, setIsPublishing] = useState(false)
  const [dialog, setDialog] = useState<OpenDialog>(null)
  const [clipboard, setClipboard] = useState<Layout | null>(null)
  const [incoming, setIncoming] = useState<Layout | null>(null)
  const [pop, setPop] = useState<Pop | null>(null)
  const [message, setMessage] = useState('')
  const keyPress = useRef(0)

  const { restaurant, drafts, selected } = state
  const draft = currentDraft(state)
  const layout = draft?.history.present ?? null
  const isPublished = restaurant.layout_status === 'published'
  const hasUnsaved = drafts.some(isDirty)
  const conflict = drafts.find((d) => d.floor.id === conflictId) ?? null
  const floorWidth = draft?.floor.width ?? 0
  const floorHeight = draft?.floor.height ?? 0
  const floor = useMemo(
    () => ({ width: floorWidth, height: floorHeight }),
    [floorWidth, floorHeight],
  )
  const problems = useMemo(() => (draft ? pieceProblems(draft) : {}), [draft])

  // Short messages go away by themselves.
  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(''), 4000)
    return () => clearTimeout(timer)
  }, [message])

  // Links inside the site.
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      hasUnsaved && currentLocation.pathname !== nextLocation.pathname,
  )
  // Closing the tab, reloading, or typing another address.
  useEffect(() => {
    if (!hasUnsaved) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [hasUnsaved])

  /* ---------- Editing ---------- */

  const select = useCallback(
    (ids: string[]) => change((old) => ({ ...old, selected: ids })),
    [change],
  )

  /** One undo step on this floor. */
  function edit(next: Layout, step: string | null = null, select?: string[]) {
    if (!draft || isPublished) return
    change((old) => {
      const changed = changeDraft(old, draft.floor.id, (d) => ({
        ...d,
        history: commit(d.history, next, step),
      }))
      return select ? { ...changed, selected: select } : changed
    })
  }

  function place(next: Layout, placed: string[]) {
    edit(next, null, placed)
    if (!wantsLessMotion()) setPop({ ids: placed })
  }

  /** Put new pieces on the floor, unless it is full. */
  function add(pieces: Layout | null, name: string) {
    if (!layout || isPublished) return
    if (!pieces) return setMessage(`${name}: too big for this floor.`)
    if (countPieces(layout) + countPieces(pieces) > LIMITS.objects) {
      return setMessage(`A floor can have at most ${LIMITS.objects} pieces.`)
    }
    place(joinLayouts(layout, pieces), piecesOf(pieces).map((p) => p.value.id))
    setMessage(`${name} added.`)
  }

  const middle = { x: floor.width / 2, y: floor.height / 2 }
  const addFromTray = (entry: CatalogEntry) => {
    if (!layout) return setMessage('Add a floor first.')
    add(placeInMiddle(createPiece(entry, middle, usedNumbers(state)), layout, floor), entry.name)
  }
  const dragFromTray = (entry: CatalogEntry) => {
    if (layout) setIncoming(createPiece(entry, { x: 0, y: 0 }, usedNumbers(state)))
  }
  const onDrop = (piece: Layout | null) => {
    setIncoming(null)
    if (piece) add(piece, 'Piece')
  }

  const hasSelection = selected.length > 0
  const step = (move: typeof undo) => {
    if (draft && !isPublished) {
      change((old) =>
        changeDraft(old, draft.floor.id, (d) => ({ ...d, history: move(d.history) })),
      )
    }
  }
  const copy = () => {
    if (!layout || !hasSelection) return
    setClipboard(copyPieces(layout, selected))
    setMessage(`${selected.length} copied.`)
  }
  const paste = (pieces = clipboard) => {
    if (!pieces) return
    const copies = makeCopies(pieces, floor, usedNumbers(state), { x: 0.5, y: 0.5 })
    add(copies, copies && countPieces(copies) === 1 ? 'Copy' : 'Copies')
    // Paste again: a bit further, not on top of the last one.
    if (copies && pieces === clipboard) setClipboard(copies)
  }
  const duplicate = () => {
    if (layout && hasSelection) paste(copyPieces(layout, selected))
  }
  const remove = () => {
    if (!layout || !hasSelection) return
    edit(filterPieces(layout, (id) => !selected.includes(id)), null, [])
    setMessage(`${selected.length} deleted. Undo brings it back.`)
  }

  /** Move or turn with the keyboard, but never outside the floor. */
  function nudge(next: Layout, key: string) {
    const isAllowed = piecesOf(next).every(
      ({ value }) => !selected.includes(value.id) || isInsideFloor(value, floor),
    )
    if (isAllowed) edit(next, key)
    else setMessage('There is no space: it would be outside the floor.')
  }

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const command = WIDE.matches ? commandOf(event) : null
    if (!command) return
    if (command.type === 'save') {
      event.preventDefault()
      return void save(drafts)
    }
    if (is3D || isPublished || !layout) return
    const needsSelection = ['copy', 'duplicate', 'delete', 'move', 'turn'].includes(command.type)
    if (needsSelection && !hasSelection) return
    event.preventDefault()
    // Holding a key down is one undo step.
    if (!event.repeat) keyPress.current += 1
    const key = `key:${keyPress.current}`
    switch (command.type) {
      case 'undo':
        return step(undo)
      case 'redo':
        return step(redo)
      case 'copy':
        return copy()
      case 'paste':
        return paste()
      case 'duplicate':
        return duplicate()
      case 'delete':
        return remove()
      case 'all':
        return select(piecesOf(layout).map((p) => p.value.id))
      case 'clear':
        return select([])
      case 'move':
        return nudge(changePieces(layout, selected, (p) => moveBox(p, command.x, command.y)), key)
      case 'turn':
        return nudge(
          changePieces(layout, selected, (p) =>
            'rotation' in p
              ? { ...p, rotation: normalizeAngle(p.rotation + command.degrees) }
              : p,
          ),
          key,
        )
    }
  })
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKeyDown(event)
    window.addEventListener('keydown', listen)
    return () => window.removeEventListener('keydown', listen)
  }, [])

  /* ---------- Screen ---------- */

  const closePublish = () => {
    setIsPublishing(false)
    setIs3D(false)
  }
  const status =
    busy === 'saving' ? 'Saving…' : hasUnsaved ? 'Unsaved changes' : isPublished ? '' : 'Saved'
  const close = () => setDialog(null)
  const tool = (label: string, onClick: () => void, isOn: boolean, keys: string) => (
    <button type="button" title={keys} aria-disabled={!isOn || undefined} onClick={() => isOn && onClick()}>
      {label}
    </button>
  )
  const pieceActions = (
    <div className="panel-pair">
      <Button variant="light" onClick={duplicate}>
        Duplicate
      </Button>
      <Button variant="light" onClick={remove}>
        Delete
      </Button>
    </div>
  )

  return (
    <main className="editor">
      <title>{`Floor plan of ${restaurant.name} | Sweetable`}</title>
      <header className="editor-top">
        <Link to="/" className="logo">
          Sweetable
        </Link>
        <h1>
          <Link to="/manage/restaurant">{restaurant.name}</Link>
        </h1>
        <Chip tone={isPublished ? 'sage' : 'butter'}>
          {isPublished ? 'Published and locked' : 'Draft, only you can see it'}
        </Chip>
        <span className="editor-status" role="status">
          {status}
        </span>
        <div className="editor-switch" role="group" aria-label="View">
          <button type="button" aria-pressed={!is3D} onClick={closePublish}>
            Plan
          </button>
          <button type="button" aria-pressed={is3D} onClick={() => setIs3D(true)}>
            3D
          </button>
        </div>
        {!isPublished && (
          <>
            <Button
              variant="light"
              busy={busy !== null}
              onClick={() => void save(drafts)}
              title="Ctrl+S"
            >
              Save draft
            </Button>
            <Button
              onClick={() => {
                select([])
                setIsPublishing(true)
                setIs3D(true)
              }}
            >
              Publish
            </Button>
          </>
        )}
      </header>

      <div className="editor-body">
        {draft && layout && (
          <EditorCanvas
            key={draft.floor.id}
            layout={layout}
            floor={floor}
            is3D={is3D}
            readOnly={isPublished}
            selected={selected}
            problems={problems}
            pop={pop}
            incoming={incoming}
            covered={isPublishing ? 440 : 0}
            onSelect={select}
            onChange={place}
            onDrop={onDrop}
            onMessage={setMessage}
            tools={
              !isPublished && (
                <>
                  {tool('Undo', () => step(undo), draft.history.past.length > 0, 'Ctrl+Z')}
                  {tool('Redo', () => step(redo), draft.history.future.length > 0, 'Ctrl+Y')}
                  {tool('Copy', copy, hasSelection, 'Ctrl+C')}
                  {tool('Paste', () => paste(), clipboard !== null, 'Ctrl+V')}
                </>
              )
            }
          />
        )}

        <aside className="editor-left" aria-label="Pieces" inert={is3D}>
          <LeftPanel
            layout={layout}
            readOnly={isPublished}
            selected={selected}
            problems={problems}
            onSelect={select}
            onAdd={addFromTray}
            onDragStart={dragFromTray}
          />
        </aside>

        <aside className="editor-right" aria-label="Details" inert={is3D}>
          {draft && layout && (
            <DetailsPanel
              layout={layout}
              floor={floor}
              readOnly={isPublished}
              selected={selected}
              problems={problems}
              usedNumbers={usedNumbers(state, selected[0])}
              defaultDeposit={restaurant.default_deposit}
              photos={state.photos}
              isSavedTable={(id) => draft.saved.tables.some((t) => t.id === id)}
              onAddPhoto={editor.addPhoto}
              onDeletePhoto={editor.deletePhoto}
              onChange={(next, key) => edit(next, key)}
              actions={pieceActions}
            >
              <h2>{draft.floor.name}</h2>
              <p>
                {floor.width} x {floor.height} metres, {layout.tables.length}{' '}
                {layout.tables.length === 1 ? 'table' : 'tables'}, up to{' '}
                {layout.tables.reduce((sum, t) => sum + t.max_guests, 0)} guests.
              </p>
              {draft.problem?.general && isDirty(draft) && (
                <FormAlert tone="error">{draft.problem.general}</FormAlert>
              )}
              {draft.hasConflict && (
                <Button onClick={() => setConflictId(draft.floor.id)}>Choose a version</Button>
              )}
              {!isPublished && (
                <div className="panel-stack">
                  <Button variant="light" onClick={() => setDialog('settings')}>
                    Rename or resize
                  </Button>
                  <Button
                    variant="light"
                    disabled={drafts.length >= LIMITS.floors}
                    onClick={() => setDialog('copy')}
                  >
                    Copy this floor
                  </Button>
                  <Button variant="light" onClick={() => setDialog('delete')}>
                    Delete this floor
                  </Button>
                </div>
              )}
              <p className="small muted">
                {isPublished
                  ? 'The layout is locked. You can still change the photos of each table.'
                  : 'Select a piece to change it. Hold Shift to select several, and Alt to place freely. Drag the empty floor to move around.'}
              </p>
            </DetailsPanel>
          )}
        </aside>

        <nav className="editor-floors" aria-label="Floors">
          {drafts.map((d) => (
            <button
              key={d.floor.id}
              type="button"
              aria-pressed={d.floor.id === state.currentId}
              onClick={() =>
                change((old) => ({ ...old, currentId: d.floor.id, selected: [] }))
              }
            >
              {d.floor.name}
              {isDirty(d) && <span className="floor-dot" role="img" aria-label="unsaved" />}
            </button>
          ))}
          {!isPublished && !is3D && drafts.length < LIMITS.floors && (
            <button type="button" onClick={() => setDialog('add')}>
              Add floor
            </button>
          )}
        </nav>

        {!draft && (
          <div className="editor-empty">
            <h2>Let’s build your first floor</h2>
            <p>Start with an empty room, then drag in the furniture.</p>
            <Button size="large" onClick={() => setDialog('add')}>
              Add a floor
            </Button>
          </div>
        )}

        <div className="editor-notices">
          {isPublished && hasUnsaved && (
            <FormAlert tone="error">
              The layout was published in another window, so your last changes can never be saved.{' '}
              <button type="button" onClick={editor.reload}>
                Show the published layout
              </button>
            </FormAlert>
          )}
          {notice && (
            <FormAlert tone={notice.tone}>
              {notice.text}{' '}
              <button type="button" onClick={() => setNotice(null)}>
                Close
              </button>
            </FormAlert>
          )}
        </div>
        <p className="editor-message" role="status">
          {message}
        </p>

        {isPublishing && !isPublished && (
          <PublishCard
            drafts={drafts}
            isRestaurantPublic={restaurant.is_published}
            busy={busy !== null}
            onSave={() => void save(drafts)}
            onPublish={() =>
              void editor.publish().then((isDone) => {
                if (isDone) closePublish()
              })
            }
            onClose={closePublish}
          />
        )}
      </div>

      {dialog === 'add' && (
        <FloorDialog
          title="Add a floor"
          start={{
            name: drafts.length ? `Floor ${drafts.length + 1}` : 'Ground floor',
            width: 14,
            height: 13,
          }}
          button="Add floor"
          countOutside={() => 0}
          onSave={editor.addFloor}
          onClose={close}
        />
      )}
      {dialog === 'settings' && draft && layout && (
        <FloorDialog
          title="Rename or resize"
          start={draft.floor}
          button="Save floor"
          countOutside={(size) =>
            piecesOf(layout).filter((p) => !isInsideFloor(p.value, size)).length
          }
          onSave={(input) => editor.updateFloor(draft.floor.id, input)}
          onClose={close}
        />
      )}
      {dialog === 'copy' && draft && (
        <Dialog
          title={`Copy ${draft.floor.name}?`}
          onClose={close}
          actions={
            <>
              <Button
                onClick={() => {
                  close()
                  void editor.copyFloor(draft)
                }}
              >
                {isDirty(draft) ? 'Save and copy' : 'Copy floor'}
              </Button>
              <Button variant="light" onClick={close}>
                Cancel
              </Button>
            </>
          }
        >
          <p>
            <strong>Copying a floor saves it first.</strong>{' '}
            {isDirty(draft)
              ? 'Your unsaved changes on this floor will be saved now.'
              : 'This floor has no unsaved changes.'}
          </p>
          <p>The copied tables get new numbers. Photos are not copied.</p>
        </Dialog>
      )}
      {dialog === 'delete' && draft && layout && (
        <Dialog
          title={`Delete ${draft.floor.name}?`}
          onClose={close}
          actions={
            <>
              <Button
                onClick={() => {
                  close()
                  void editor.deleteFloor(draft)
                }}
              >
                Delete floor
              </Button>
              <Button variant="light" onClick={close}>
                Keep it
              </Button>
            </>
          }
        >
          <p>
            This deletes the floor with everything on it ({countPieces(layout)} pieces and all table
            photos). It happens at once, and undo cannot bring it back.
          </p>
        </Dialog>
      )}

      {conflict && dialog !== 'overwrite' && (
        <Dialog
          title={`${conflict.floor.name} has a newer version`}
          onClose={() => setConflictId(null)}
          actions={
            <>
              <Button
                busy={busy !== null}
                onClick={() => void editor.loadNewerVersion(conflict.floor.id)}
              >
                Load the newer version
              </Button>
              <Button variant="light" onClick={() => setDialog('overwrite')}>
                Save my version instead
              </Button>
              <Button variant="light" onClick={() => setConflictId(null)}>
                Decide later
              </Button>
            </>
          }
        >
          <p>
            Somebody saved this floor in another window after you opened it. Your work is not saved,
            but it is still here.
          </p>
          <p>If you load the newer version, one undo brings your own version back.</p>
        </Dialog>
      )}
      {conflict && dialog === 'overwrite' && (
        <Dialog
          title="Replace the newer version?"
          onClose={close}
          actions={
            <>
              <Button
                onClick={() => {
                  close()
                  setConflictId(null)
                  void editor.saveOverNewer(conflict)
                }}
              >
                Yes, replace it with mine
              </Button>
              <Button variant="light" onClick={close}>
                Go back
              </Button>
            </>
          }
        >
          <p>
            The changes that were saved in the other window will be lost, and nobody can bring them
            back.
          </p>
        </Dialog>
      )}

      {blocker.state === 'blocked' && (
        <Dialog
          title="Leave without saving?"
          onClose={blocker.reset}
          actions={
            <>
              <Button onClick={blocker.reset}>Stay here</Button>
              <Button variant="light" onClick={blocker.proceed}>
                Leave and lose my changes
              </Button>
            </>
          }
        >
          <p>
            These floors have unsaved changes:{' '}
            {drafts
              .filter(isDirty)
              .map((d) => d.floor.name)
              .join(', ')}
            .
          </p>
        </Dialog>
      )}
    </main>
  )
}

export function LayoutEditorPage() {
  const editor = useLayoutEditor()
  const isWide = useIsWide()
  const { state, loadError } = editor

  if (loadError) {
    return (
      <MessagePage
        title="We could not load your floor plan"
        text={loadError.message}
        sticker="booked"
      >
        <Button onClick={editor.reload}>Try again</Button>
      </MessagePage>
    )
  }
  if (state === undefined) {
    return <MessagePage title="One moment" text="Loading your floor plan." sticker="held" />
  }
  if (state === null) {
    return (
      <MessagePage
        title="First, your restaurant"
        text="Give your restaurant a name. After that you can build its floors."
        sticker="cup"
      >
        <ButtonLink to="/manage/restaurant">Set up my restaurant</ButtonLink>
      </MessagePage>
    )
  }
  return (
    <>
      {/* Hidden, not removed: a smaller window must not throw away work. */}
      <div className="editor-wide" hidden={!isWide}>
        <Editor editor={editor} state={state} />
      </div>
      {!isWide && (
        <MessagePage
          title="This room needs more space"
          text="Building a floor plan works best on a laptop or a big screen, at least 1280 pixels wide. Nothing is lost if you only made the window smaller."
          sticker="cup"
        >
          <ButtonLink to="/manage/restaurant">Back to my restaurant</ButtonLink>
        </MessagePage>
      )}
    </>
  )
}
