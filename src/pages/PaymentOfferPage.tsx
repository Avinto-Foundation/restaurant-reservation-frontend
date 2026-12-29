import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router'
import { bookingsApi, type BookableTable, type TableOffer } from '../api/bookings'
import { toApiError, type ApiError } from '../api/errors'
import { BookingShell } from '../booking/BookingShell'
import { findTable, usePlace, type Place } from '../booking/place'
import { isTemporary } from '../booking/problems'
import { TableSummary } from '../booking/TableSummary'
import { TryAgain } from '../booking/TryAgain'
import { useLoad } from '../booking/useLoad'
import {
  clockName,
  dateOf,
  formatLongDate,
  formatMoney,
  formatSeats,
  restaurantPath,
  timeOf,
} from '../booking/visit'
import { within } from '../booking/within'
import { Button, ButtonLink } from '../components/Button'
import { Card } from '../components/Card'
import { Dialog } from '../components/Dialog'
import { FormAlert } from '../components/FormAlert'
import { Gingham } from '../components/Gingham'
import { PixelSticker } from '../components/PixelSticker'
import { formatTime } from '../search/search'
import './CheckoutPage.css'
import './PaymentOfferPage.css'
import './TablesPage.css'

/** The offer is over: a table was chosen, or the money comes back. */
function Closed({ offer }: { offer: TableOffer }) {
  const amount = formatMoney(offer.deposit, offer.currency)
  const isAccepted = offer.status === 'accepted'
  const titleRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => titleRef.current?.focus({ preventScroll: true }), [])
  return (
    <div className="payment-result">
      <Card>
        <div className="form">
          <div role="status" className="payment-news">
            <PixelSticker name={isAccepted ? 'free' : 'small'} size={56} />
            <h1 ref={titleRef} tabIndex={-1}>
              {isAccepted ? 'You have a new table!' : 'You get your money back'}
            </h1>
            <p>
              {isAccepted
                ? `Your deposit of ${amount} is used for it. The table number and all details are in your email.`
                : `We give back all of your deposit, ${amount}. It can take some days to arrive.`}
            </p>
            {offer.status === 'expired' && <p>This offer is over, so no table can be chosen.</p>}
          </div>
          {isAccepted ? (
            <ButtonLink to="/bookings">My bookings</ButtonLink>
          ) : (
            <ButtonLink to={restaurantPath(offer.restaurant)}>Book another time</ButtonLink>
          )}
        </div>
      </Card>
    </div>
  )
}

interface OpenProps {
  token: string
  offer: TableOffer
  place: Place | null
  onAnswer: (offer: TableOffer) => void
  onReload: () => void
}

function OpenOffer({ token, offer, place, onAnswer, onReload }: OpenProps) {
  const amount = formatMoney(offer.deposit, offer.currency)
  /** Newer than the offer, after somebody else took one of them. */
  const [newer, setNewer] = useState<BookableTable[] | null>(null)
  const tables = newer ?? offer.tables
  const [chosenId, setChosenId] = useState<string | null>(null)
  const chosen = tables.find(({ id }) => id === chosenId) ?? null
  const [busy, setBusy] = useState<'table' | 'refund' | null>(null)
  const [error, setError] = useState<{ error: ApiError; during: 'table' | 'refund' } | null>(null)
  const [isAsking, setIsAsking] = useState(false)
  const [needsChoice, setNeedsChoice] = useState(false)
  const alertRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (error) alertRef.current?.focus()
  }, [error])

  async function answer(during: 'table' | 'refund', send: () => Promise<TableOffer>) {
    if (busy) return
    setBusy(during)
    setError(null)
    try {
      onAnswer(await within(send()))
    } catch (caught) {
      const problem = toApiError(caught)
      if (problem.code === 'table_taken') {
        setNewer((problem.body as { alternatives?: BookableTable[] }).alternatives ?? [])
        setChosenId(null)
      }
      setIsAsking(false)
      setError({ error: problem, during })
      setBusy(null)
      // The offer has ended meanwhile. Its latest state says how.
      if (problem.code === 'offer_closed' || problem.code === 'no_tables_left') onReload()
    }
  }

  function accept() {
    setNeedsChoice(!chosen)
    if (chosen) void answer('table', () => bookingsApi.acceptOffer(token, chosen.id))
  }
  const refund = () => void answer('refund', () => bookingsApi.declineOffer(token))

  const until = `${formatLongDate(dateOf(offer.expires_at))}, ${formatTime(timeOf(offer.expires_at))}`
  const summary = chosen ?? tables[0]
  return (
    <div className="checkout">
      <Card>
        <div className="form">
          <h1>Choose another table</h1>
          <p>
            We received your deposit of {amount}, but the time to pay was over and your table was
            given to somebody else. Take a similar table at the same time, or get all your money
            back.
          </p>
          <p>
            <strong>Please answer before {until}</strong>
            {place && ` (${clockName(place.restaurant.timezone)})`}. After that you get all your
            money back.
          </p>
          <div ref={alertRef} tabIndex={-1}>
            {error &&
              (isTemporary(error.error) ? (
                <TryAgain
                  error={error.error}
                  onRetry={error.during === 'table' ? accept : refund}
                  busy={busy !== null}
                />
              ) : (
                <FormAlert tone="error">
                  {Object.values(error.error.fields)[0] ?? error.error.message}
                </FormAlert>
              ))}
          </div>
          {tables.length > 0 ? (
            <>
              <fieldset
                className="offer-tables"
                aria-describedby={needsChoice && !chosen ? 'offer-problem' : undefined}
              >
                <legend>Which table would you like?</legend>
                {tables.map((table) => {
                  const found = findTable(place, table.id)
                  return (
                    <label key={table.id}>
                      <input
                        type="radio"
                        name="table"
                        checked={table.id === chosenId}
                        disabled={busy !== null}
                        onChange={() => setChosenId(table.id)}
                      />
                      <span>
                        <strong>Table {table.number}</strong>
                        {[found?.zone?.name, found?.floor.name, formatSeats(table)]
                          .filter(Boolean)
                          .join(', ')}
                      </span>
                    </label>
                  )
                })}
              </fieldset>
              {needsChoice && !chosen && (
                <p id="offer-problem" role="alert" className="field-error">
                  Please choose a table first.
                </p>
              )}
              <p>Your deposit stays the same. You do not pay again.</p>
              <Button size="large" busy={busy !== null} onClick={accept}>
                {busy === 'table'
                  ? 'Booking…'
                  : chosen
                    ? `Take table ${chosen.number}`
                    : 'Take this table'}
              </Button>
            </>
          ) : (
            <>
              <p role="status">
                <strong>No similar table is free right now.</strong> You can look again until the
                time is over, or take your money back.
              </p>
              <Button
                variant="light"
                onClick={() => {
                  setNewer(null)
                  setError(null)
                  onReload()
                }}
              >
                Look again
              </Button>
            </>
          )}
          <Button variant="light" busy={busy !== null} onClick={() => !busy && setIsAsking(true)}>
            Get {amount} back
          </Button>
        </div>
      </Card>
      {summary && (
        <div className="checkout-side">
          <TableSummary
            place={place}
            visit={{
              tableId: summary.id,
              tableNumber: summary.number,
              startsAt: offer.starts_at,
              endsAt: offer.ends_at,
              partySize: offer.party_size,
            }}
          />
        </div>
      )}
      {isAsking && (
        <Dialog
          title="Take your money back?"
          onClose={() => !busy && setIsAsking(false)}
          actions={
            <>
              <Button busy={busy !== null} onClick={refund}>
                {busy ? 'One moment…' : `Yes, give ${amount} back`}
              </Button>
              <Button
                variant="light"
                busy={busy !== null}
                onClick={() => !busy && setIsAsking(false)}
              >
                Go back
              </Button>
            </>
          }
        >
          <p>
            You get all of your deposit back, {amount}. Then you have no table for this visit, and
            you cannot use this link to choose one any more.
          </p>
        </Dialog>
      )}
    </div>
  )
}

/** From the email after a late payment: another table, or the money. */
export function PaymentOfferPage() {
  const { token = '' } = useParams()
  const { data, error, reload } = useLoad(token, (signal) => bookingsApi.offer(token, signal))
  // Our own answer counts at once, and stays while the offer is loaded again.
  const [seen, setSeen] = useState<TableOffer | null>(null)
  const [known, setKnown] = useState<{ token: string; offer: TableOffer } | null>(null)
  if (data && data !== seen) {
    setSeen(data)
    setKnown({ token, offer: data })
  }
  const offer = known?.token === token ? known.offer : null
  const place = usePlace(offer?.restaurant ?? null)

  return (
    <BookingShell title="Your late payment" name={place?.restaurant.name} look="page">
      {offer && !(error && !isTemporary(error)) ? (
        <div>
          <div className="checkout-cloth">
            <Gingham foot="var(--sage)" />
          </div>
          {error && <TryAgain error={error} onRetry={reload} />}
          {offer.status === 'open' ? (
            <OpenOffer
              key={token}
              token={token}
              offer={offer}
              place={place}
              onAnswer={(next) => setKnown({ token, offer: next })}
              onReload={reload}
            />
          ) : (
            <Closed offer={offer} />
          )}
        </div>
      ) : (
        <div className="tables-message">
          {error && isTemporary(error) ? (
            <TryAgain error={error} onRetry={reload} />
          ) : error ? (
            <>
              <PixelSticker name="held" size={56} />
              <h1>We do not know this link</h1>
              <p role="status">
                A part of it may be missing. Please open the link in your email again. Without an
                answer you get all your money back.
              </p>
              <ButtonLink to="/bookings">My bookings</ButtonLink>
            </>
          ) : (
            <p role="status">Loading your tables…</p>
          )}
        </div>
      )}
    </BookingShell>
  )
}
