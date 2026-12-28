import { useId, useState, type FormEvent } from 'react'
import { Button } from '../components/Button'
import { Dialog } from '../components/Dialog'
import { Field } from '../components/Field'
import { addDays, defaultSlot, formatTime, MAX_DAYS_AHEAD, today, type Slot } from './search'
import { useSearch } from './searchContext'

/** Every half hour of the day. */
const TIMES = Array.from(
  { length: 48 },
  (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`,
)

interface Props {
  onClose: () => void
  /** null means any time. */
  onChoose: (slot: Pick<Slot, 'date' | 'time'> | null) => void
}

export function SlotDialog({ onClose, onChoose }: Props) {
  const { search, isSuggestion } = useSearch()
  const [start] = useState(() => search.slot ?? defaultSlot())
  const [date, setDate] = useState(start.date)
  const [time, setTime] = useState(start.time)
  const [firstDay] = useState(today)
  const formId = useId()
  const timeId = useId()

  // A link can hold a time between two half hours.
  const times = TIMES.includes(start.time) ? TIMES : [...TIMES, start.time].sort()

  function submit(event: FormEvent) {
    event.preventDefault()
    onChoose({ date, time })
  }

  return (
    <Dialog
      title="When would you like to eat?"
      onClose={onClose}
      actions={
        <>
          <Button type="submit" form={formId}>
            Show free tables
          </Button>
          {search.slot && !isSuggestion && (
            <Button variant="light" onClick={() => onChoose(null)}>
              Any time
            </Button>
          )}
          <Button variant="light" onClick={onClose}>
            Cancel
          </Button>
        </>
      }
    >
      <form id={formId} className="slot-form" onSubmit={submit}>
        <Field
          label="Date"
          type="date"
          required
          min={firstDay}
          max={addDays(firstDay, MAX_DAYS_AHEAD)}
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        <div className="field">
          <label htmlFor={timeId}>Time</label>
          <select
            id={timeId}
            className="field-control"
            value={time}
            onChange={(e) => setTime(e.target.value)}
          >
            {times.map((value) => (
              <option key={value} value={value}>
                {formatTime(value)}
              </option>
            ))}
          </select>
        </div>
      </form>
    </Dialog>
  )
}
