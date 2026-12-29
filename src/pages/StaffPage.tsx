import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { toApiError, type ApiError } from '../api/errors'
import { restaurantsApi } from '../api/restaurants'
import { teamApi, type Team, type TeamBooking } from '../api/team'
import { useAuth } from '../auth/authContext'
import { staleBooking } from '../booking/manage'
import { explain, isTemporary } from '../booking/problems'
import { TryAgain } from '../booking/TryAgain'
import { useLoad } from '../booking/useLoad'
import { dateOf, timeOf } from '../booking/visit'
import { within } from '../booking/within'
import { Button, ButtonLink } from '../components/Button'
import { Field } from '../components/Field'
import { MessagePage } from '../components/MessagePage'
import { PixelSticker } from '../components/PixelSticker'
import { formatDate, formatGuests, formatTime } from '../search/search'
import { AskDialog } from '../staff/AskDialog'
import { BookingList } from '../staff/BookingList'
import { BookingDetails, TableDetails, type Question } from '../staff/Details'
import { allowedNow, shift, type Doubt } from '../staff/rules'
import { StaffLegend, StaffMap, StaffTables } from '../staff/StaffMap'
import { BlockDialog, WalkInDialog } from '../staff/TableDialogs'
import { useChime } from '../staff/useChime'
import { useStaffFloor, type Alert } from '../staff/useStaffFloor'
import './StaffPage.css'

/** First: who are we, and is there a floor plan to work with? */
export function StaffPage() {
  const { user, logout } = useAuth()
  const { data: team, error, reload } = useLoad(`team ${user?.id}`, (signal) =>
    within(teamApi.mine(signal)),
  )
  const isManager = user?.role === 'manager'

  if (error?.status === 404) {
    return (
      <MessagePage
        title="You do not work for a restaurant yet"
        text={
          isManager
            ? 'Set up your restaurant first. Then this page shows its tables and bookings.'
            : 'Ask the manager of your restaurant to add you to the team.'
        }
        sticker="small"
      >
        {isManager ? (
          <ButtonLink to="/manage/restaurant">Set up my restaurant</ButtonLink>
        ) : (
          <Button onClick={logout}>Log out</Button>
        )}
      </MessagePage>
    )
  }
  if (error) {
    return (
      <MessagePage title={explain(error).title} text={explain(error).text} sticker="held">
        <Button onClick={reload}>Try again</Button>
      </MessagePage>
    )
  }
  if (!team) return <MessagePage title="One moment" text="Opening the floor." sticker="held" />
  if (team.layout_status !== 'published') {
    return (
      <MessagePage
        title="Publish your floor plan first"
        text={
          isManager
            ? 'The staff screen shows your published tables. Finish your floor plan and publish it.'
            : 'The staff screen shows the published tables. Ask your manager to publish the floor plan.'
        }
        sticker="blocked"
      >
        {isManager ? (
          <ButtonLink to="/manage/layout">Open the floor plan</ButtonLink>
        ) : (
          <Button onClick={reload}>Check again</Button>
        )}
      </MessagePage>
    )
  }
  return <Floor team={team} />
}

type Chosen = { table: string } | { booking: string } | null

interface Notice {
  tone: 'good' | 'problem'
  text: string
}

function Floor({ team }: { team: Team }) {
  const { user, logout } = useAuth()
  const { slug, turnover_minutes: turnover } = team
  const plan = useLoad(`floors ${slug}`, (signal) => within(restaurantsApi.floors(slug, signal)))
  const [date, setDate] = useState<string | null>(null)
  const staffFloor = useStaffFloor(date, true)
  const { known, day, isPaused, error, alerts, dismiss, refresh, learn } = staffFloor
  const chime = useChime(alerts[0]?.id ?? 0)

  const [floorId, setFloorId] = useState<number | null>(null)
  const [isList, setIsList] = useState(false)
  const [search, setSearch] = useState('')
  const [chosen, setChosen] = useState<Chosen>(null)
  const [question, setQuestion] = useState<Question | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [busy, setBusy] = useState(false)
  const noticeRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLHeadingElement>(null)

  // Show the news about a click, also when the button that was clicked is gone.
  useEffect(() => {
    if (notice) noticeRef.current?.focus()
  }, [notice])

  if (!known) {
    return error ? (
      <MessagePage title={explain(error).title} text={explain(error).text} sticker="held">
        <Button onClick={refresh}>Try again</Button>
      </MessagePage>
    ) : (
      <MessagePage title="One moment" text="Opening the floor." sticker="held" />
    )
  }

  const { now, tables, today } = known
  const getNow = () => shift(now, Date.now() - known.loadedAt)
  const places = new Map(plan.data?.flatMap((floor) => floor.tables.map((t) => [t.id, t] as const)))
  const floors = plan.data ? [...plan.data].sort((a, b) => a.position - b.position) : []
  const floor = floors.find(({ id }) => id === floorId) ?? floors[0]
  const shownTables = floor ? tables.filter((table) => table.floor === floor.id) : tables

  const everyBooking = [
    ...today.bookings,
    ...(known.other?.bookings ?? []),
    ...tables.flatMap(({ booking }) => booking ?? []),
  ]
  const chosenTable = chosen && 'table' in chosen
    ? tables.find(({ id }) => id === chosen.table) : undefined
  const chosenBooking = chosen && 'booking' in chosen
    ? everyBooking.find(({ reference }) => reference === chosen.booking) : undefined
  const markedTable = chosenTable?.id ?? chosenBooking?.table ?? null

  const arriving = today.bookings.filter(
    ({ status, ends_at }) => status === 'confirmed' && Date.parse(ends_at) > Date.parse(now),
  )
  const next = arriving[0]
  const canNext = next && allowedNow(next, tables.find(({ id }) => id === next.table), now)
  const seated = tables.filter(({ state }) => state === 'seated').length
  const soon = tables.filter(({ state }) => state === 'reserved_soon').length
  const doubt: Doubt = error ? 'connection' : isPaused || known.holdsUnknown ? 'holds' : null
  const isToday = !date || date === today.date

  function pickBooking(reference: string) {
    setChosen({ booking: reference })
    setNotice(null)
    const id = everyBooking.find((one) => one.reference === reference)?.table
    const on = tables.find((table) => table.id === id)?.floor
    if (on !== undefined) setFloorId(on)
  }

  function closeDetails() {
    setChosen(null)
    setNotice(null)
    // The list is only there after this change.
    requestAnimationFrame(() => listRef.current?.focus())
  }

  /**
   * One change. When somebody else was faster, show the latest state and wait
   * for a new click. Only a problem that can go away by itself is given back.
   */
  async function change(send: () => Promise<TeamBooking>, done: string): Promise<ApiError | null> {
    setBusy(true)
    try {
      learn(await within(send()))
      setNotice({ tone: 'good', text: done })
    } catch (caught) {
      const problem = toApiError(caught)
      if (isTemporary(problem)) return problem
      const latest = staleBooking(problem) as TeamBooking | null
      if (latest) learn(latest)
      setNotice({
        tone: 'problem',
        text: latest
          ? 'Somebody else changed this booking first. Below is the latest state. Please check it, then choose again.'
          : problem.message,
      })
    } finally {
      setBusy(false)
      void refresh()
    }
    return null
  }

  async function changeNow(send: () => Promise<TeamBooking>, done: string) {
    if (busy) return
    const problem = await change(send, done)
    if (problem) setNotice({ tone: 'problem', text: explain(problem).text })
  }

  const actions = {
    now,
    busy,
    onAsk: setQuestion,
    onSeat: ({ reference, version, table_number }: TeamBooking) =>
      changeNow(() => teamApi.seat(reference, version), `Seated at table ${table_number}.`),
    onFinish: ({ reference, version, table_number }: TeamBooking) =>
      changeNow(() => teamApi.finish(reference, version), `Table ${table_number} is finished.`),
  }

  async function unblock({ reference, version, table_number }: { reference: string; version: number; table_number: number }) {
    if (busy) return
    setBusy(true)
    try {
      await within(teamApi.unblock(reference, version))
      setNotice({ tone: 'good', text: `Table ${table_number} is not blocked any more.` })
    } catch (caught) {
      const problem = toApiError(caught)
      setNotice({
        tone: 'problem',
        text: problem.status === 409
          ? 'Somebody else changed this block first. Below is the latest state.'
          : explain(problem).text,
      })
    }
    await refresh()
    setBusy(false)
  }

  const dialogProps = {
    tables,
    places,
    turnover,
    getNow,
    onOutdated: () => void refresh(),
    onClose: () => setQuestion(null),
    onDone: (text: string, table: string) => {
      setQuestion(null)
      setChosen({ table })
      setNotice({ tone: 'good', text })
      void refresh()
    },
  }

  return (
    <div className="staff">
      <title>{`${team.name} | Staff screen`}</title>
      <header className="staff-bar">
        <div>
          <h1>
            {Number(timeOf(now).slice(0, 2)) >= 17 ? 'Tonight' : 'Today'}, {formatDate(today.date)}
          </h1>
          <p className="small">{team.name}</p>
        </div>
        <p className="staff-counts">
          <span>{formatTime(timeOf(now))}</span>
          <span>{seated} seated</span>
          <span>{soon} arriving soon</span>
        </p>
        <div className="staff-bar-actions">
          <button type="button" className="staff-quiet" aria-pressed={chime.isOn} onClick={chime.toggle}>
            Sound {chime.isOn ? 'on' : 'off'}
          </button>
          {user?.role === 'manager' ? (
            <Link className="staff-quiet" to="/manage/restaurant">
              My restaurant
            </Link>
          ) : (
            <button type="button" className="staff-quiet" onClick={logout}>
              Log out
            </button>
          )}
          <Button variant="pink" onClick={() => setQuestion({ ask: 'walk-in', table: null })}>
            Add walk-in
          </Button>
        </div>
      </header>

      <div className="staff-news">
        <div role="log" aria-label="Alerts" className="staff-alerts">
          {alerts.map((alert) => (
            <AlertRow
              key={alert.id}
              alert={alert}
              onShow={() => {
                pickBooking(alert.booking.reference)
                dismiss(alert.id)
              }}
              onDismiss={() => dismiss(alert.id)}
            />
          ))}
        </div>
      </div>

      <main className="staff-main">
        <section className="staff-floor" aria-label="Tables">
          <div className="staff-tabs">
            <div role="group" aria-label="Floor">
              {floors.map(({ id, name }) => {
                const free = tables.filter((t) => t.floor === id && t.state === 'free').length
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={id === floor?.id}
                    onClick={() => setFloorId(id)}
                  >
                    {name}, {doubt === 'holds' ? 'free tables not known' : `${free} free${doubt ? '?' : ''}`}
                  </button>
                )
              })}
            </div>
            {floor && (
              <button type="button" aria-pressed={isList} onClick={() => setIsList(!isList)}>
                List
              </button>
            )}
          </div>
          {/* On the map itself, so that it never looks normal when it can be wrong. */}
          <div role="alert">
            {doubt && (
              <div className="staff-doubt">
                <PixelSticker name="held" size={26} />
                {doubt === 'connection' ? (
                  <p>
                    <strong>Not live. This is how it was at {formatTime(timeOf(now))}.</strong>{' '}
                    The last try to get the news did not work. We keep trying.
                  </p>
                ) : (
                  <p>
                    <strong>We are not sure which tables are free.</strong> We cannot see which tables
                    guests are booking online. Check before you seat a walk-in.
                  </p>
                )}
              </div>
            )}
          </div>
          {plan.error && (
            <div className="staff-plan-problem">
              {team.is_published || isTemporary(plan.error) ? (
                <TryAgain error={plan.error} onRetry={plan.reload} />
              ) : (
                <p>
                  The map appears when the restaurant is published. Until then you can work with
                  this list.
                </p>
              )}
            </div>
          )}
          {floor && !isList ? (
            <StaffMap
              floor={floor}
              tables={shownTables}
              chosenId={markedTable}
              doubt={doubt}
              onPick={(table) => {
                setChosen({ table })
                setNotice(null)
              }}
            />
          ) : (
            <StaffTables
              tables={shownTables}
              chosenId={markedTable}
              doubt={doubt}
              onPick={(table) => {
                setChosen({ table })
                setNotice(null)
              }}
            />
          )}
          <StaffLegend />
        </section>

        <div className="staff-side">
          {chosen && (
            <button type="button" className="staff-back" onClick={closeDetails}>
              Back to the bookings
            </button>
          )}
          <div ref={noticeRef} tabIndex={-1} role="status">
            {notice && <p className={`staff-notice staff-notice-${notice.tone}`}>{notice.text}</p>}
          </div>
          {chosenTable ? (
            <TableDetails
              table={chosenTable}
              place={places.get(chosenTable.id)}
              bookings={today.bookings}
              blocks={today.blocks}
              onUnblock={unblock}
              onPick={pickBooking}
              {...actions}
            />
          ) : chosenBooking ? (
            <BookingDetails
              booking={chosenBooking}
              table={tables.find(({ id }) => id === chosenBooking.table)}
              {...actions}
            />
          ) : chosen ? (
            <p>This is not in the list any more.</p>
          ) : (
            <section>
              <h2 ref={listRef} tabIndex={-1}>
                {isToday ? "Today's bookings" : `Bookings, ${formatDate(date)}`}
              </h2>
              <div className="staff-find">
                <Field
                  label="Day"
                  type="date"
                  value={date ?? today.date}
                  onChange={(event) => setDate(event.target.value || null)}
                />
                {!isToday && (
                  <Button variant="light" onClick={() => setDate(null)}>
                    Today
                  </Button>
                )}
                <Field
                  label="Search"
                  type="search"
                  placeholder="Name, phone or reference"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>
              {day ? (
                <BookingList
                  bookings={day.bookings}
                  search={search}
                  nextReference={isToday && next ? next.reference : null}
                  nextActions={
                    (canNext?.seat || canNext?.noShow) && (
                      <div className="staff-next-actions">
                        {canNext.seat && (
                          <Button busy={busy} onClick={() => actions.onSeat(next)}>
                            Seat party
                          </Button>
                        )}
                        {canNext.noShow && (
                          <Button
                            variant="light"
                            busy={busy}
                            onClick={() => setQuestion({ ask: 'no-show', booking: next })}
                          >
                            No-show
                          </Button>
                        )}
                      </div>
                    )
                  }
                  onPick={pickBooking}
                />
              ) : (
                <p role="status">{error ? 'This day could not be loaded yet.' : 'Loading this day…'}</p>
              )}
            </section>
          )}
        </div>
      </main>

      {question?.ask === 'walk-in' && <WalkInDialog first={question.table} {...dialogProps} />}
      {question?.ask === 'block' && <BlockDialog first={question.table} {...dialogProps} />}
      {(question?.ask === 'no-show' || question?.ask === 'cancel') && (
        <AskDialog
          ask={question.ask}
          booking={question.booking}
          onSend={change}
          onClose={() => setQuestion(null)}
        />
      )}
    </div>
  )
}

function AlertRow({ alert, onShow, onDismiss }: {
  alert: Alert
  onShow: () => void
  onDismiss: () => void
}) {
  const { kind, isLarge, name, booking } = alert
  return (
    <div className={`staff-alert staff-alert-${kind}`}>
      <PixelSticker name={kind === 'new' ? 'star' : 'booked'} size={22} />
      <p>
        <strong>
          {kind === 'new' ? 'New booking' : 'Cancelled'}
          {isLarge && ', large party'}:
        </strong>{' '}
        {name}, {formatDate(dateOf(booking.starts_at))}, {formatTime(timeOf(booking.starts_at))}, table{' '}
        {booking.table_number}, {formatGuests(booking.party_size)}
      </p>
      <button type="button" aria-label={`Show the booking of ${name}`} onClick={onShow}>
        Show
      </button>
      <button type="button" aria-label={`Close the alert about ${name}`} onClick={onDismiss}>
        Close
      </button>
    </div>
  )
}
