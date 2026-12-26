import { useState, type FormEvent } from 'react'
import { ApiError, toApiError } from '../api/errors'
import type { FloorInput } from '../api/layouts'
import { Button } from '../components/Button'
import { Dialog } from '../components/Dialog'
import { Field } from '../components/Field'
import { FormAlert } from '../components/FormAlert'
import type { Size } from './geometry'
import { withoutIds } from './layoutErrors'

interface Props {
  title: string
  start: { name: string } & Size
  button: string
  /** How many pieces would be outside a floor of this size. */
  countOutside: (size: Size) => number
  onSave: (input: FloorInput) => Promise<void>
  onClose: () => void
}

/** Name and size of a floor. Used for a new floor and for changing one. */
export function FloorDialog({ title, start, button, countOutside, onSave, onClose }: Props) {
  const [name, setName] = useState(start.name)
  const [width, setWidth] = useState(String(start.width))
  const [height, setHeight] = useState(String(start.height))
  const [error, setError] = useState<ApiError | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    const size = { width: Number(width), height: Number(height) }
    const outside = countOutside(size)
    if (outside) {
      const things = outside === 1 ? '1 piece' : `${outside} pieces`
      return setError(new ApiError(0, `${things} would be outside the floor. Move them first.`))
    }
    setBusy(true)
    setError(null)
    try {
      await onSave({ name: name.trim(), ...size })
      onClose()
    } catch (caught) {
      setError(toApiError(caught))
      setBusy(false)
    }
  }

  const isOutside = error?.message.startsWith('Outside the floor')
  return (
    <Dialog
      title={title}
      onClose={onClose}
      actions={
        <>
          <Button type="submit" form="floor-form" busy={busy}>
            {busy ? 'Saving…' : button}
          </Button>
          <Button variant="light" onClick={onClose}>
            Cancel
          </Button>
        </>
      }
    >
      <form id="floor-form" className="floor-form" onSubmit={submit}>
        {error && (
          <FormAlert tone="error">
            {withoutIds(error.message)}
            {isOutside && ' If you already moved them, save the draft first.'}
          </FormAlert>
        )}
        <Field
          label="Name"
          required
          pattern=".*\S.*"
          title="Type a name"
          maxLength={50}
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={error?.fields.name}
        />
        <div className="panel-pair">
          <Field
            label="Width (m)"
            type="number"
            required
            min={1}
            max={100}
            step="any"
            value={width}
            onChange={(event) => setWidth(event.target.value)}
            error={error?.fields.width}
          />
          <Field
            label="Depth (m)"
            type="number"
            required
            min={1}
            max={100}
            step="any"
            value={height}
            onChange={(event) => setHeight(event.target.value)}
            error={error?.fields.height}
          />
        </div>
        <p className="small muted">This is saved at once. Undo does not change it back.</p>
      </form>
    </Dialog>
  )
}
