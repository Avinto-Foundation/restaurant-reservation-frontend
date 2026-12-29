import { useState, type FormEvent } from 'react'
import { toApiError, type ApiError } from '../api/errors'
import { teamApi, type TableNow } from '../api/team'
import type { FloorTable } from '../api/types'
import { explain } from '../booking/problems'
import { formatSeats, timeOf } from '../booking/visit'
import { within } from '../booking/within'
import { Button } from '../components/Button'
import { Dialog } from '../components/Dialog'
import { Field } from '../components/Field'
import { FormAlert } from '../components/FormAlert'
import { formatGuests, formatTime, MAX_GUESTS } from '../search/search'
import { minutesLeft, shift, SHORTEST_WALK_IN } from './rules'

interface Props {
  tables: TableNow[]
  /** Seats and more, from the floor plan. Empty when it could not be loaded. */
  places: Map<string, FloorTable>
  /** The table that was open. */
  first: string | null
  turnover: number
  /** The time on the restaurant's clock now, also between two refreshes. */
  getNow: () => string
  /** It worked. */
  onDone: (text: string, tableId: string) => void
  /** The server knows more than we do, so load again. */
  onOutdated: () => void
  onClose: () => void
}

const takenFrom = (error: ApiError) =>
  (error.body as { taken_from?: string | null } | null)?.taken_from ?? null

const clock = (moment: string) => formatTime(timeOf(moment))

/** Seats guests without a booking, now. */
export function WalkInDialog({
  tables, places, first, turnover, getNow, onDone, onOutdated, onClose,
}: Props) {
  const [table, setTable] = useState(first ?? '')
  const [guests, setGuests] = useState('2')
  const [name, setName] = useState('')
  /** The table is taken from this moment, says the server. */
  const [taken, setTaken] = useState<{ table: string; from: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [problems, setProblems] = useState<Record<string, string>>({})

  const now = Date.parse(getNow())
  const count = Number(guests)
  const isCount = Number.isInteger(count) && count >= 1 && count <= MAX_GUESTS
  const leftAt = (one: TableNow) =>
    one.next_starts_at ? minutesLeft(one.next_starts_at, now, turnover) : Infinity
  // A table that is reserved soon can still take a short visit.
  const choices = tables.filter(
    (one) =>
      (one.state === 'free' || one.state === 'reserved_soon') &&
      leftAt(one) >= SHORTEST_WALK_IN &&
      (!isCount || count <= (places.get(one.id)?.max_guests ?? MAX_GUESTS)),
  )
  const chosen = choices.find(({ id }) => id === table)
  const limit =
    taken && taken.table === table
      ? taken.from
      : chosen?.state === 'reserved_soon' ? chosen.next_starts_at : null
  const left = limit ? minutesLeft(limit, now, turnover) : null
  const isTooShort = left !== null && left < SHORTEST_WALK_IN

  async function send(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    const found: Record<string, string> = {}
    if (!isCount) found.guests = `Enter 1 to ${MAX_GUESTS} guests.`
    if (!chosen) found.table = 'Choose a table.'
    setProblems(found)
    if (!chosen || !isCount || isTooShort) return
    setBusy(true)
    try {
      const booking = await within(
        teamApi.walkIn({
          table: chosen.id,
          party_size: count,
          contact_name: name.trim(),
          ...(limit && {
            minutes: Math.min(720, minutesLeft(limit, Date.parse(getNow()), turnover)),
          }),
        }),
      )
      onDone(
        `${formatGuests(count)} seated at table ${booking.table_number} until ${clock(booking.ends_at)}.`,
        chosen.id,
      )
    } catch (caught) {
      const problem = toApiError(caught)
      const from = takenFrom(problem)
      setBusy(false)
      if (problem.status === 409) onOutdated()
      if (from) setTaken({ table: chosen.id, from })
      else setProblems({ form: explain(problem).text })
    }
  }

  return (
    <Dialog
      title="Add walk-in"
      onClose={() => !busy && onClose()}
      actions={
        <>
          <Button type="submit" form="walk-in" busy={busy} disabled={isTooShort}>
            {busy
              ? 'One moment…'
              : left !== null && !isTooShort && limit
                ? `Seat them for ${left} minutes`
                : 'Seat them now'}
          </Button>
          <Button variant="light" busy={busy} onClick={() => !busy && onClose()}>
            Close
          </Button>
        </>
      }
    >
      <form id="walk-in" className="staff-form" noValidate onSubmit={send}>
        <Field
          label="Guests"
          type="number"
          inputMode="numeric"
          min={1}
          max={MAX_GUESTS}
          value={guests}
          error={problems.guests}
          onChange={(event) => setGuests(event.target.value)}
        />
        <div className="field">
          <label htmlFor="walk-in-table">Table</label>
          <select
            id="walk-in-table"
            className="field-control"
            value={chosen ? table : ''}
            aria-invalid={problems.table ? true : undefined}
            aria-describedby={problems.table ? 'walk-in-table-error' : undefined}
            onChange={(event) => setTable(event.target.value)}
          >
            <option value="">{choices.length ? 'Choose a table' : 'No table is free for this group'}</option>
            {choices.map((one) => {
              const place = places.get(one.id)
              return (
                <option key={one.id} value={one.id}>
                  Table {one.number}
                  {place && `, ${formatSeats(place)}`}
                  {one.state === 'reserved_soon' && `, free for ${leftAt(one)} minutes`}
                </option>
              )
            })}
          </select>
          {problems.table && (
            <p id="walk-in-table-error" className="field-error">
              {problems.table}
            </p>
          )}
        </div>
        <Field
          label="Name (optional)"
          autoComplete="off"
          maxLength={150}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </form>
      <div role="status">
        {limit && left !== null && (
          <p className="staff-money">
            <strong>The table is reserved from {clock(limit)}.</strong>{' '}
            {isTooShort
              ? 'There is not enough time before that. Please choose another table.'
              : `With ${turnover} minutes to clean it, they can stay for ${left} minutes.`}
          </p>
        )}
      </div>
      {problems.form && <FormAlert tone="error">{problems.form}</FormAlert>}
    </Dialog>
  )
}

const HOUR = 60 * 60_000

/** Keeps a table free from now on, for example for a repair. */
export function BlockDialog({ tables, first, getNow, onDone, onOutdated, onClose }: Props) {
  const table = tables.find(({ id }) => id === first)
  // Written without an offset: the time on the restaurant's clock.
  const [until, setUntil] = useState(() => shift(getNow(), 2 * HOUR).slice(0, 16))
  const [reason, setReason] = useState('')
  const [taken, setTaken] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [untilError, setUntilError] = useState('')
  if (!table) return null

  async function send(event: FormEvent) {
    event.preventDefault()
    if (busy || !table) return
    setTaken(null)
    setError('')
    if (!until || until <= getNow().slice(0, 16)) {
      return setUntilError('Choose a time that is still to come.')
    }
    setBusy(true)
    try {
      const block = await within(
        teamApi.block({ table: table.id, ends_at: until, reason: reason.trim() }),
      )
      onDone(`Table ${table.number} is blocked until ${clock(block.ends_at)}.`, table.id)
    } catch (caught) {
      const problem = toApiError(caught)
      setBusy(false)
      if (problem.status === 409) onOutdated()
      const from = takenFrom(problem)
      if (from) setTaken(from)
      else setError(explain(problem).text)
    }
  }

  return (
    <Dialog
      title={`Block table ${table.number}?`}
      onClose={() => !busy && onClose()}
      actions={
        <>
          <Button type="submit" form="block" busy={busy}>
            {busy ? 'One moment…' : 'Block table'}
          </Button>
          <Button variant="light" busy={busy} onClick={() => !busy && onClose()}>
            Close
          </Button>
        </>
      }
    >
      <p>Nobody can book it from now until the end time.</p>
      <form id="block" className="staff-form" noValidate onSubmit={send}>
        <Field
          label="Until"
          type="datetime-local"
          hint="On the restaurant's clock."
          value={until}
          min={getNow().slice(0, 16)}
          error={untilError}
          onChange={(event) => {
            setUntil(event.target.value)
            setUntilError('')
          }}
        />
        <Field
          label="Reason (optional)"
          maxLength={500}
          autoComplete="off"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </form>
      {taken && (
        <FormAlert tone="error">
          <p>The table is reserved from {clock(taken)}, so the block must end before that.</p>
          <Button
            variant="light"
            onClick={() => {
              setUntil(taken.slice(0, 16))
              setTaken(null)
            }}
          >
            End at {clock(taken)}
          </Button>
        </FormAlert>
      )}
      {error && <FormAlert tone="error">{error}</FormAlert>}
    </Dialog>
  )
}
