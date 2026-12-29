import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import {
  bookingsApi,
  type BookableTable,
  type Booking,
  type ChangeTerms,
  type WantedPlace,
} from '../api/bookings'
import { toApiError, type ApiError } from '../api/errors'
import { Button, ButtonLink } from '../components/Button'
import { Card } from '../components/Card'
import { FormAlert } from '../components/FormAlert'
import { formatGuests } from '../search/search'
import { staleBooking, visitOf, isSameVisit, type Managed } from './manage'
import { findTable, type Place } from './place'
import { isTemporary } from './problems'
import { SimilarTables } from './SimilarTables'
import { TableSummary } from './TableSummary'
import { TryAgain } from './TryAgain'
import { useLoad } from './useLoad'
import {
  changePath,
  clockName,
  dateOf,
  doorPath,
  formatLongDate,
  formatMoney,
  formatRange,
  hasDeposit,
  type Visit,
} from './visit'
import { within } from './within'

interface Props {
  managed: Managed
  place: Place
  visit: Visit & { time: string }
  /** The id of the wanted table, or "any". */
  table: string
}

/** The preview of a change. Only "Confirm the change" saves it. */
export function ChangeReview({ managed, place, visit, table }: Props) {
  const { door, booking, reload, update } = managed
  const { version, currency } = booking
  const navigate = useNavigate()
  const wanted: WantedPlace = {
    table,
    date: visit.date,
    time: visit.time,
    party_size: visit.partySize,
  }
  // A newer booking asks for a new preview by itself.
  const { data, error: loadError, reload: loadAgain } = useLoad(`change ${version}`, (signal) =>
    within(bookingsApi.previewChange(door, wanted, signal)),
  )
  /** The server's newer terms, after "the refund rule has changed". */
  const [newer, setNewer] = useState<ChangeTerms | null>(null)
  const [busy, setBusy] = useState(false)
  const [saveError, setSaveError] = useState<{ error: ApiError; version: number } | null>(null)
  const [firstVersion] = useState(version)

  const hasNewTerms = newer?.version === version
  // The preview must belong to the booking that the guest sees here.
  const isOutdated = data !== null && data.version !== version
  const preview = data && !isOutdated ? { ...data, ...(hasNewTerms ? newer : {}) } : null
  const error = (saveError?.version === version ? saveError.error : null) ?? loadError
  // For example already started, or not confirmed any more.
  const isRefused = error?.status === 409 && error.code !== 'table_taken'
  useEffect(() => {
    if (isOutdated || isRefused) reload()
  }, [isOutdated, isRefused, reload])

  const news = hasNewTerms
    ? 'The refund rule has changed. Please check it again.'
    : version !== firstVersion
      ? 'This booking has changed. Here are the latest details. Please check them again.'
      : null

  // Move the focus to the news, so that a second Enter cannot confirm it.
  const newsRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (news || saveError) newsRef.current?.focus()
  }, [news, newer, version, saveError])

  function finish(changed: Booking) {
    update(changed, 'changed')
    navigate(doorPath(door), { replace: true })
  }

  async function confirm() {
    if (busy || !preview) return
    // Exactly the table that the guest sees, also after "any".
    const seen = { ...wanted, table: preview.table.id }
    setBusy(true)
    setSaveError(null)
    try {
      finish(await within(bookingsApi.change(door, seen, preview)))
    } catch (caught) {
      const problem = toApiError(caught)
      const latest = staleBooking(problem)
      const terms = (problem.body as { preview?: ChangeTerms } | null)?.preview
      setBusy(false)
      if (latest && latest.table === seen.table && isSameVisit(visitOf(latest), visit)) {
        finish(latest) // Our own earlier try did work.
      } else if (latest) {
        update(latest)
      } else if (problem.code === 'refund_changed' && terms) {
        setNewer(terms)
      } else {
        setSaveError({ error: problem, version })
      }
    }
  }

  const isSameTime = isSameVisit(visit, visitOf(booking))
  // At the same time the guest's own table is "free" too, but it is no change.
  const similar = (
    (error?.body as { alternatives?: BookableTable[] } | null)?.alternatives ?? []
  ).filter(({ id }) => !isSameTime || id !== booking.table)
  const isNoChange = error?.status === 400 && isSameTime && Object.keys(error.fields).length === 0

  const deposit = hasDeposit(booking.deposit) ? formatMoney(booking.deposit, currency) : null
  const isTaken = error?.code === 'table_taken'
  const shown = isTaken ? null : preview

  return (
    <div className="checkout">
      <Card>
        <div className="form">
          <h1>Check your change</h1>
          <div ref={newsRef} tabIndex={-1} className="change-news">
            {news && <FormAlert tone="error">{news}</FormAlert>}
            {error && isTaken ? (
              <SimilarTables
                message={error.message}
                tables={similar}
                place={place}
                pathFor={(id) => changePath(door, visit, { table: id })}
              />
            ) : error && isTemporary(error) ? (
              <TryAgain
                error={error}
                onRetry={error === loadError ? loadAgain : confirm}
                busy={busy}
              />
            ) : (
              error && (
                <FormAlert tone="error">
                  {isNoChange
                    ? 'You already have this table at this time, so nothing would change.'
                    : (Object.values(error.fields)[0] ?? error.message)}
                </FormAlert>
              )
            )}
          </div>
          {!preview && !error && <p role="status">Checking your change…</p>}
          {shown && (
            <>
              <dl className="facts">
                <Row
                  name="Date and time"
                  before={formatWhen(booking)}
                  after={formatWhen(shown)}
                />
                <Row
                  name="Table"
                  before={tableText(place, booking.table, booking.table_number)}
                  after={tableText(place, shown.table.id, shown.table.number)}
                />
                <Row
                  name="Guests"
                  before={formatGuests(booking.party_size)}
                  after={formatGuests(shown.party_size)}
                />
              </dl>
              <p className="small muted">
                Times are on the restaurant’s clock ({clockName(place.restaurant.timezone)}).
              </p>
              <div className="checkout-deposit" role="status">
                <h2>Your deposit stays the same</h2>
                {deposit ? (
                  <>
                    <p>It is still {deposit}. You pay nothing more for this change.</p>
                    <p>
                      <strong>
                        Refund limit:{' '}
                        {shown.max_refund_percent > 0
                          ? `at most ${shown.max_refund_percent}% of the deposit`
                          : 'no refund'}
                        .
                      </strong>{' '}
                      {shown.refund_message}
                    </p>
                  </>
                ) : (
                  <p>
                    This booking has no deposit, also after the change. You pay nothing, so there is
                    nothing to give back if you cancel later.
                  </p>
                )}
              </div>
              <Button size="large" busy={busy} onClick={confirm}>
                {busy ? 'Changing…' : 'Confirm the change'}
              </Button>
            </>
          )}
          <div className="checkout-buttons">
            <ButtonLink to={changePath(door, visit, 'tables')} variant="light">
              Choose another table
            </ButtonLink>
            <ButtonLink to={changePath(door, visit)} variant="light">
              Choose another time
            </ButtonLink>
            <ButtonLink to={doorPath(door)} variant="light">
              Keep my booking as it is
            </ButtonLink>
          </div>
        </div>
      </Card>
      {shown && (
        <div className="checkout-side">
          <TableSummary
            place={place}
            visit={{
              tableId: shown.table.id,
              tableNumber: shown.table.number,
              startsAt: shown.starts_at,
              endsAt: shown.ends_at,
              partySize: shown.party_size,
            }}
          />
        </div>
      )}
    </div>
  )
}

const formatWhen = ({ starts_at, ends_at }: { starts_at: string; ends_at: string }) =>
  `${formatLongDate(dateOf(starts_at))}, ${formatRange(starts_at, ends_at)}`

const tableText = (place: Place, id: string, number: number) =>
  [`Table ${number}`, findTable(place, id)?.zone?.name].filter(Boolean).join(', ')

function Row({ name, before, after }: { name: string; before: string; after: string }): ReactNode {
  return (
    <div>
      <dt>{name}</dt>
      <dd>
        {after}
        <span className="change-before">
          {before === after ? 'Stays the same' : `Before: ${before}`}
        </span>
      </dd>
    </div>
  )
}
