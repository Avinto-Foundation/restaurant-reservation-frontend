import { useState, type ChangeEvent } from 'react'
import { toApiError } from '../api/errors'
import { PICTURE_TYPES, pictureProblem } from '../api/pictures'
import type { TablePhoto } from '../api/types'
import { Button } from '../components/Button'
import { Dialog } from '../components/Dialog'
import { LIMITS } from './layout'

interface Props {
  photos: TablePhoto[]
  /** The server only knows saved tables. */
  isSaved: boolean
  onAdd: (file: File) => Promise<void>
  onDelete: (photoId: number) => Promise<void>
}

/** Photos are saved at once. This also works after publishing. */
export function TablePhotos({ photos, isSaved, onAdd, onDelete }: Props) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [deleting, setDeleting] = useState<TablePhoto | null>(null)

  async function run(work: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await work()
    } catch (caught) {
      setError(toApiError(caught).fields.image ?? toApiError(caught).message)
    } finally {
      setBusy(false)
    }
  }

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = '' // So the same file can be chosen again.
    if (!file) return
    const problem = pictureProblem(file)
    if (problem) setError(problem)
    else void run(() => onAdd(file))
  }

  return (
    <div className="photos">
      <p className="panel-label">
        Photos ({photos.length} of {LIMITS.photos})
      </p>
      {photos.length > 0 && (
        <ul>
          {photos.map((photo, i) => (
            <li key={photo.id}>
              <img src={photo.image} alt={`Photo ${i + 1} of this table`} />
              <button
                type="button"
                aria-label={`Delete photo ${i + 1}`}
                onClick={() => setDeleting(photo)}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      {!isSaved && <p className="small muted">Save the draft first, then add photos.</p>}
      {isSaved && photos.length < LIMITS.photos && (
        <label className="photo-add">
          <input type="file" accept={PICTURE_TYPES.join(',')} onChange={choose} />
          {busy ? 'Working…' : 'Add photo'}
        </label>
      )}
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      {deleting && (
        <Dialog
          title="Delete this photo?"
          onClose={() => setDeleting(null)}
          actions={
            <>
              <Button
                onClick={() => {
                  setDeleting(null)
                  void run(() => onDelete(deleting.id))
                }}
              >
                Delete photo
              </Button>
              <Button variant="light" onClick={() => setDeleting(null)}>
                Keep it
              </Button>
            </>
          }
        >
          <p>This happens at once. Undo cannot bring the photo back.</p>
        </Dialog>
      )}
    </div>
  )
}
