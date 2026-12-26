import { useState } from 'react'
import { Button } from '../components/Button'
import { Card } from '../components/Card'
import { Dialog } from '../components/Dialog'
import { PixelSticker } from '../components/PixelSticker'
import { isDirty, type FloorDraft } from './state'

interface Props {
  drafts: FloorDraft[]
  /** Hidden restaurants stay hidden, also after publishing the layout. */
  isRestaurantPublic: boolean
  busy: boolean
  onSave: () => void
  onPublish: () => void
  onClose: () => void
}

/** Screen 07: check everything, then lock the layout for good. */
export function PublishCard({
  drafts,
  isRestaurantPublic,
  busy,
  onSave,
  onPublish,
  onClose,
}: Props) {
  const [isAsking, setIsAsking] = useState(false)
  const [isSure, setIsSure] = useState(false)
  const hasUnsaved = drafts.some(isDirty)
  const checks = [
    { text: 'There is at least one floor', isDone: drafts.length > 0 },
    ...drafts.map(({ floor, history }) => {
      const count = history.present.tables.length
      const tables = count === 1 ? '1 table' : `${count} tables`
      return {
        text: count ? `${floor.name} has ${tables}` : `${floor.name} needs a table`,
        isDone: count > 0,
      }
    }),
    { text: hasUnsaved ? 'Save your changes first' : 'Everything is saved', isDone: !hasUnsaved },
  ]
  const isReady = checks.every((check) => check.isDone)

  return (
    <section className="publish-card" aria-label="Publish">
      <Card>
        <h1>Ready to open the doors?</h1>
        <p>
          <strong>Publishing locks this layout for good.</strong> You cannot move, add or delete
          anything afterwards. Only table photos can still change.
        </p>
        <ul>
          {checks.map(({ text, isDone }) => (
            <li key={text}>
              <PixelSticker
                name={isDone ? 'free' : 'booked'}
                size={24}
                label={isDone ? 'Done:' : 'Missing:'}
              />
              {text}
            </li>
          ))}
        </ul>
        {!isRestaurantPublic && (
          <p className="small muted">
            Your restaurant is still hidden, so guests will not see the layout until you turn on
            “Show my restaurant to guests”.
          </p>
        )}
        <div className="publish-actions">
          {hasUnsaved ? (
            <Button busy={busy} onClick={onSave}>
              Save draft
            </Button>
          ) : (
            isReady && (
              <Button
                busy={busy}
                onClick={() => {
                  setIsSure(false)
                  setIsAsking(true)
                }}
              >
                Publish and lock layout
              </Button>
            )
          )}
          <Button variant="light" onClick={onClose}>
            Keep editing
          </Button>
        </div>
      </Card>
      {isAsking && (
        <Dialog
          title="Lock it forever?"
          onClose={() => setIsAsking(false)}
          actions={
            <>
              <Button
                disabled={!isSure}
                onClick={() => {
                  setIsAsking(false)
                  onPublish()
                }}
              >
                Yes, publish and lock
              </Button>
              <Button variant="light" onClick={() => setIsAsking(false)}>
                Not yet
              </Button>
            </>
          }
        >
          <p>Nobody can undo this, not even an administrator.</p>
          <label className="panel-check">
            <input
              type="checkbox"
              checked={isSure}
              onChange={(event) => setIsSure(event.target.checked)}
            />
            I understand that the layout is locked for good
          </label>
        </Dialog>
      )}
    </section>
  )
}
