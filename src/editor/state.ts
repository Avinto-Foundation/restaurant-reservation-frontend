import type { Floor, FloorLayout, ManagedRestaurant, TablePhoto } from '../api/types'
import { commit, replaceVersion, startHistory, type History } from './history'
import { findPiece, type AnyPiece, type Layout } from './layout'
import type { LayoutErrors } from './layoutErrors'

/** One floor in the editor, with its own unsaved work and its own undo. */
export interface FloorDraft {
  floor: Floor
  history: History<Layout>
  /** What the server has. The same object as the present: nothing to save. */
  saved: Layout
  problem: {
    general: string
    /** The piece as it was refused. After a change the message goes away. */
    pieces: Record<string, { message: string; piece: AnyPiece }>
  } | null
  /** The server has a newer version than the one we started from (409). */
  hasConflict: boolean
  /** A newer version that was loaded over unsaved work. */
  loadedOver: Layout | null
}

export interface EditorState {
  restaurant: ManagedRestaurant
  drafts: FloorDraft[]
  currentId: number | null
  selected: string[]
  /** Photos are saved at once, so they are not part of undo. */
  photos: Record<string, TablePhoto[]>
}

export const isDirty = (draft: FloorDraft) => draft.history.present !== draft.saved

const toLayout = ({ zones, tables, items }: FloorLayout): Layout => ({ zones, tables, items })

const toFloor = ({ id, name, position, width, height, version }: Floor): Floor => ({
  id,
  name,
  position,
  width,
  height,
  version,
})

const photosOf = (layout: Layout) => Object.fromEntries(layout.tables.map((t) => [t.id, t.photos]))

export function createDraft(answer: FloorLayout): FloorDraft {
  const layout = toLayout(answer)
  return {
    floor: toFloor(answer),
    history: startHistory(layout),
    saved: layout,
    problem: null,
    hasConflict: false,
    loadedOver: null,
  }
}

export function createState(restaurant: ManagedRestaurant, floors: FloorLayout[]): EditorState {
  return {
    restaurant,
    drafts: floors.map(createDraft),
    currentId: floors[0]?.id ?? null,
    selected: [],
    photos: Object.assign({}, ...floors.map(photosOf)),
  }
}

export const currentDraft = (state: EditorState) =>
  state.drafts.find((d) => d.floor.id === state.currentId) ?? null

export function changeDraft(
  state: EditorState,
  floorId: number,
  change: (draft: FloorDraft) => FloorDraft,
): EditorState {
  const drafts = state.drafts.map((d) => (d.floor.id === floorId ? change(d) : d))
  const current = drafts.find((d) => d.floor.id === state.currentId)
  // Undo can remove a selected piece.
  const selected = current
    ? state.selected.filter((id) => findPiece(current.history.present, id))
    : []
  return { ...state, drafts, selected }
}

export function addDraft(state: EditorState, answer: FloorLayout): EditorState {
  return {
    ...state,
    drafts: [...state.drafts, createDraft(answer)].sort(
      (a, b) => a.floor.position - b.floor.position,
    ),
    currentId: answer.id,
    selected: [],
    photos: { ...state.photos, ...photosOf(answer) },
  }
}

export function removeDraft(state: EditorState, floorId: number): EditorState {
  const drafts = state.drafts.filter((d) => d.floor.id !== floorId)
  return { ...state, drafts, currentId: drafts[0]?.floor.id ?? null, selected: [] }
}

/** The save worked. Changes made while it was running stay unsaved. */
export function markSaved(
  state: EditorState,
  floorId: number,
  sent: Layout,
  answer: FloorLayout,
): EditorState {
  const saved = toLayout(answer)
  const next = changeDraft(state, floorId, (draft) => ({
    floor: { ...draft.floor, version: answer.version },
    history: replaceVersion(draft.history, sent, saved),
    saved,
    problem: null,
    hasConflict: false,
    loadedOver: null,
  }))
  return { ...next, photos: { ...next.photos, ...photosOf(saved) } }
}

/** The save was refused. All work stays, with messages next to the pieces. */
export function markFailed(
  state: EditorState,
  floorId: number,
  sent: Layout,
  errors: LayoutErrors,
  hasConflict: boolean,
): EditorState {
  return changeDraft(state, floorId, (draft) => ({
    ...draft,
    hasConflict,
    problem: {
      general: errors.general,
      pieces: Object.fromEntries(
        Object.entries(errors.pieces).flatMap(([id, message]) => {
          const piece = findPiece(sent, id)?.value
          return piece ? [[id, { message, piece }]] : []
        }),
      ),
    },
  }))
}

/** Show the newer version. It is one undo step, so old work can come back. */
export function loadNewer(state: EditorState, answer: FloorLayout): EditorState {
  const saved = toLayout(answer)
  const next = changeDraft(state, answer.id, (draft) => ({
    floor: toFloor(answer),
    history: commit(draft.history, saved),
    saved,
    problem: null,
    hasConflict: false,
    loadedOver: saved,
  }))
  return { ...next, photos: { ...next.photos, ...photosOf(saved) } }
}

/**
 * Would saving throw away a version from another window? True after a 409, and
 * also when that version was loaded and then undone again.
 */
export function wouldOverwrite({ hasConflict, loadedOver, history }: FloorDraft): boolean {
  if (hasConflict) return true
  if (!loadedOver) return false
  return history.present !== loadedOver && !history.past.includes(loadedOver)
}

/** Messages that still fit: the piece has not changed since the save. */
export function pieceProblems(draft: FloorDraft): Record<string, string> {
  const problems: Record<string, string> = {}
  for (const [id, { message, piece }] of Object.entries(draft.problem?.pieces ?? {})) {
    if (findPiece(draft.history.present, id)?.value === piece) problems[id] = message
  }
  return problems
}

/**
 * Numbers that a new table cannot have. For other floors the saved numbers
 * count too, because the server compares with what is saved there.
 */
export function usedNumbers(state: EditorState, exceptTableId?: string): Set<number> {
  const used = new Set<number>()
  for (const draft of state.drafts) {
    const lists = [draft.history.present.tables]
    if (draft.floor.id !== state.currentId) lists.push(draft.saved.tables)
    for (const table of lists.flat()) {
      if (table.id !== exceptTableId) used.add(table.number)
    }
  }
  return used
}
