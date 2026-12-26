import { useCallback, useEffect, useState } from 'react'
import { ApiError, toApiError } from '../api/errors'
import { layoutsApi, type FloorInput } from '../api/layouts'
import { restaurantsApi } from '../api/restaurants'
import type { ManagedRestaurant, TablePhoto } from '../api/types'
import { readLayoutErrors, withoutIds } from './layoutErrors'
import {
  addDraft,
  changeDraft,
  createState,
  isDirty,
  loadNewer,
  markFailed,
  markSaved,
  removeDraft,
  wouldOverwrite,
  type EditorState,
  type FloorDraft,
} from './state'

export interface Notice {
  tone: 'error' | 'success'
  text: string
}

async function loadEverything(signal?: AbortSignal): Promise<EditorState | null> {
  const restaurant = await restaurantsApi.mine(signal)
  if (!restaurant) return null
  const floors = await layoutsApi.floors(signal)
  return createState(
    restaurant,
    await Promise.all(floors.map((floor) => layoutsApi.load(floor.id, signal))),
  )
}

const messageOf = (error: unknown) => withoutIds(toApiError(error).message)

/** Talks to the server and keeps the editor's data. */
export function useLayoutEditor() {
  // undefined: loading. null: the manager has no restaurant yet.
  const [state, setState] = useState<EditorState | null>()
  const [loadError, setLoadError] = useState<ApiError | null>(null)
  const [attempt, setAttempt] = useState(1)
  const [busy, setBusy] = useState<'saving' | 'working' | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  /** The floor whose 409 the manager has to decide about. */
  const [conflictId, setConflictId] = useState<number | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    loadEverything(controller.signal)
      .then(setState)
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setLoadError(toApiError(error))
      })
    return () => controller.abort()
  }, [attempt])

  const change = useCallback((edit: (state: EditorState) => EditorState) => {
    setState((old) => (old ? edit(old) : old))
  }, [])

  const reload = () => {
    setLoadError(null)
    setNotice(null)
    setConflictId(null)
    setState(undefined)
    setAttempt((n) => n + 1)
  }

  /** Save one floor. Returns what went wrong, or null. */
  async function saveOne(draft: FloorDraft, version = draft.floor.version): Promise<string | null> {
    const id = draft.floor.id
    const sent = draft.history.present
    try {
      const answer = await layoutsApi.save(id, version, sent)
      change((old) => markSaved(old, id, sent, answer))
      return null
    } catch (caught) {
      const error = toApiError(caught)
      if (error.status !== 409) {
        const errors = readLayoutErrors(error, sent)
        change((old) => markFailed(old, id, sent, errors, draft.hasConflict))
        return errors.general
      }
      // 409 has two reasons: a newer version, or a layout that was published.
      const restaurant = await restaurantsApi.mine().catch(() => null)
      if (restaurant?.layout_status === 'published') {
        change((old) => ({ ...old, restaurant }))
        return 'The layout was published in another window, so it is locked for good.'
      }
      const general = 'This floor was saved in another window after you opened it.'
      change((old) => markFailed(old, id, sent, { general, pieces: {} }, true))
      setConflictId(id)
      return general
    }
  }

  /** Save floors one after another. A failed floor does not stop the others. */
  async function save(drafts: FloorDraft[]): Promise<boolean> {
    const dirty = drafts.filter(isDirty)
    if (busy || !dirty.length) return !busy
    // Never write over somebody's newer version without asking first.
    const mustAsk = dirty.filter(wouldOverwrite)
    const free = dirty.filter((draft) => !wouldOverwrite(draft))
    setBusy('saving')
    setNotice(null)
    const saved: string[] = []
    const failed: string[] = mustAsk.map(
      ({ floor }) => `${floor.name} (there is a newer version, please choose)`,
    )
    for (const draft of free) {
      const problem = await saveOne(draft)
      if (problem) failed.push(`${draft.floor.name} (${problem.replace(/\.$/, '')})`)
      else saved.push(draft.floor.name)
    }
    if (mustAsk.length) setConflictId(mustAsk[0].floor.id)
    if (failed.length) {
      setNotice({
        tone: 'error',
        text: [
          saved.length && `Saved: ${saved.join(', ')}.`,
          `Not saved: ${failed.join(', ')}.`,
          'The unsaved changes are still here.',
        ]
          .filter(Boolean)
          .join(' '),
      })
    }
    setBusy(null)
    return !failed.length
  }

  /** Run one request. Shows the error, and returns whether it worked. */
  async function run(work: () => Promise<void>, done?: string): Promise<boolean> {
    if (busy) return false
    setBusy('working')
    setNotice(null)
    try {
      await work()
      if (done) setNotice({ tone: 'success', text: done })
      return true
    } catch (error) {
      setNotice({ tone: 'error', text: messageOf(error) })
      return false
    } finally {
      setBusy(null)
    }
  }

  const loadNewerVersion = (id: number) =>
    run(async () => {
      const answer = await layoutsApi.load(id)
      change((old) => loadNewer(old, answer))
      setConflictId(null)
    }, 'The newer version is loaded. Undo brings your own version back.')

  /** Only after the manager confirmed it. */
  const saveOverNewer = (draft: FloorDraft) =>
    run(async () => {
      const { version } = await layoutsApi.load(draft.floor.id)
      setConflictId(null)
      const problem = await saveOne(draft, version)
      if (problem) throw new ApiError(0, `${draft.floor.name} is not saved. ${problem}`)
    }, `Your version of ${draft.floor.name} is saved.`)

  // These two throw, so that the form can show the error next to its fields.

  async function addFloor(input: FloorInput) {
    const floor = await layoutsApi.addFloor(input)
    const answer = await layoutsApi.load(floor.id)
    change((old) => addDraft(old, answer))
  }

  async function updateFloor(id: number, input: FloorInput) {
    const { name, width, height } = await layoutsApi.updateFloor(id, input)
    change((old) =>
      changeDraft(old, id, (draft) => ({
        ...draft,
        floor: { ...draft.floor, name, width, height },
      })),
    )
  }

  const deleteFloor = (draft: FloorDraft) =>
    run(async () => {
      await layoutsApi.deleteFloor(draft.floor.id)
      change((old) => removeDraft(old, draft.floor.id))
    }, `${draft.floor.name} is deleted.`)

  /** The server copies what is saved, so save first. */
  async function copyFloor(draft: FloorDraft) {
    if (!(await save([draft]))) return
    await run(async () => {
      const copy = await layoutsApi.copyFloor(draft.floor.id)
      const answer = await layoutsApi.load(copy.id)
      change((old) => addDraft(old, answer))
    }, `${draft.floor.name} is copied. The tables have new numbers.`)
  }

  const publish = () =>
    run(async () => {
      const restaurant: ManagedRestaurant = await layoutsApi.publish()
      change((old) => ({ ...old, restaurant }))
    }, 'Your layout is published and locked.')

  const setPhotos = (tableId: string, edit: (photos: TablePhoto[]) => TablePhoto[]) =>
    change((old) => ({
      ...old,
      photos: { ...old.photos, [tableId]: edit(old.photos[tableId] ?? []) },
    }))

  async function addPhoto(tableId: string, file: File) {
    const photo = await layoutsApi.addPhoto(tableId, file)
    setPhotos(tableId, (photos) => [...photos, photo])
  }

  async function deletePhoto(tableId: string, photoId: number) {
    await layoutsApi.deletePhoto(tableId, photoId)
    setPhotos(tableId, (photos) => photos.filter((p) => p.id !== photoId))
  }

  return {
    state,
    change,
    loadError,
    reload,
    busy,
    notice,
    setNotice,
    conflictId,
    setConflictId,
    save,
    loadNewerVersion,
    saveOverNewer,
    addFloor,
    updateFloor,
    deleteFloor,
    copyFloor,
    publish,
    addPhoto,
    deletePhoto,
  }
}

export type LayoutEditor = ReturnType<typeof useLayoutEditor>
