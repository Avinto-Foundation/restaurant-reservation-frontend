import type { ApiError } from '../api/errors'
import { Button } from '../components/Button'
import { PixelSticker } from '../components/PixelSticker'
import { explain } from './problems'
import './notes.css'

interface Props {
  error: ApiError
  onRetry: () => void
  busy?: boolean
}

/** A friendly message with a button, for problems that go away by themselves. */
export function TryAgain({ error, onRetry, busy }: Props) {
  const { title, text } = explain(error)
  return (
    <div className="note note-problem" role="alert">
      <PixelSticker name="held" size={26} />
      <div>
        <p>
          <strong>{title}</strong>
        </p>
        <p>{text}</p>
        <Button variant="light" busy={busy} onClick={() => !busy && onRetry()}>
          {busy ? 'Trying…' : 'Try again'}
        </Button>
      </div>
    </div>
  )
}
