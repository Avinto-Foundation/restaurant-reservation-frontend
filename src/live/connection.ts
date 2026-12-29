import { ApiError } from '../api/errors'

// One WebSocket that tells which tables are taken, and when. It knows nothing
// about React. The messages and codes are in the backend README, "Live updates".

/** A time when a table is taken. The cleaning time is already in "until". */
export interface BusyTime {
  from: string
  until: string
  state: string
}

/** For each table id, when it is taken on the watched day. */
export type LiveTables = ReadonlyMap<string, BusyTime[]>

/**
 * "off": there is no news, so ask the API. "paused": the server cannot see the
 * holds, so no table may be shown as free.
 */
export type LiveStatus = 'off' | 'live' | 'paused'

export interface TeamToken {
  token: string
  /** Milliseconds until this token ends. */
  lasts: number
}

interface Options {
  /** For example /restaurants/momo-garden/live/ */
  path: string
  /** null is today, on the restaurant's clock. */
  date: string | null
  /** Only for the team. `refused` is a token that the server did not take. */
  getToken?: (refused: string | null) => Promise<TeamToken>
  /** All tables. `isFirst` is true for the first news of each connection. */
  onTables: (tables: LiveTables, isFirst: boolean) => void
  onStatus: (status: LiveStatus) => void
}

type Message =
  | { type: 'state' | 'tables'; tables: { id: string; busy: BusyTime[] }[] }
  | { type: 'paused' }

const SECOND = 1000
/** Trying again cannot help: a wrong message, no access, no such restaurant. */
const FINAL_CODES = [4400, 4403, 4404, 4413, 1009]
const LOGIN_ENDED = 4401
const TOO_MANY_MESSAGES = 4429
const LONGEST_WAIT = 30 * SECOND
/** The server counts messages for one minute. */
const LIMIT_WAIT = 60 * SECOND
/** The server must say something in this time. */
const ANSWER_TIME = 10 * SECOND
/**
 * Ask for the full state again this often. A connection can die without a
 * word, and at midnight "today" is another day.
 */
const CHECK_EVERY = 60 * SECOND
/** After this time a connection counts as good, and the waits start small again. */
const GOOD_AFTER = 20 * SECOND
const RENEW_BEFORE = 60 * SECOND

/** The address of the API with another scheme, also behind the demo link. */
function liveUrl(path: string): string {
  const url = new URL(import.meta.env.VITE_API_URL ?? '', window.location.href)
  const scheme = url.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${scheme}//${url.host}/ws/v1${path}`
}

/** Keeps a connection open while the page is visible. Returns how to close it. */
export function openLive({ path, date, getToken, onTables, onStatus }: Options): () => void {
  /** The connection that gives the news. */
  let active: WebSocket | null = null
  /** A new connection that has not said anything yet. */
  let next: WebSocket | null = null
  let isStarting = false
  /** We closed for ever, or the server does not want us. */
  let isOver = false
  let status: LiveStatus = 'off'
  let tables = new Map<string, BusyTime[]>()
  let tries = 0
  /** After a limit, nothing may bring us back before this moment. */
  let notBefore = 0
  let refused: string | null = null
  let retryTimer: number | undefined
  let renewTimer: number | undefined
  let activeTimers: number[] = []

  const isWanted = () =>
    !isOver && document.visibilityState === 'visible' && navigator.onLine !== false

  function setStatus(now: LiveStatus) {
    if (status === now) return
    status = now
    onStatus(now)
  }

  function clearActiveTimers() {
    activeTimers.forEach((timer) => window.clearTimeout(timer))
    activeTimers = []
  }

  function drop() {
    window.clearTimeout(retryTimer)
    window.clearTimeout(renewTimer)
    clearActiveTimers()
    const sockets = [active, next]
    active = next = null
    sockets.forEach((socket) => socket?.close())
    setStatus('off')
  }

  function retry() {
    window.clearTimeout(retryTimer)
    if (!isWanted()) return
    // Partly random, so that not everybody comes back at once.
    const wait = Math.min(LONGEST_WAIT, 2 ** tries * SECOND) * (0.5 + Math.random() / 2)
    tries += 1
    retryTimer = window.setTimeout(start, Math.max(wait, notBefore - Date.now()))
  }

  async function start() {
    window.clearTimeout(retryTimer)
    if (!isWanted() || isStarting || next) return
    isStarting = true
    let login: TeamToken | null = null
    let socket: WebSocket
    try {
      if (getToken) login = await getToken(refused)
      if (!isWanted()) return
      socket = new WebSocket(liveUrl(path))
    } catch (error) {
      // The login has ended, or this browser refuses the address.
      if (!(error instanceof ApiError) || error.status === 401) isOver = true
      else if (!active) retry()
      return
    } finally {
      isStarting = false
    }
    listen(socket, login)
  }

  function listen(socket: WebSocket, login: TeamToken | null) {
    next = socket
    const send = (message: object) => socket.send(JSON.stringify(message))
    const watch = () => send(date ? { type: 'watch', date } : { type: 'watch' })
    const giveUp = window.setTimeout(() => lost(0), ANSWER_TIME)
    const isOurs = () => socket === active || socket === next

    socket.onopen = () => {
      if (login) send({ type: 'login', token: login.token })
      watch()
    }
    socket.onmessage = (event) => {
      if (!isOurs()) return
      window.clearTimeout(giveUp)
      const isFirst = socket === next
      if (isFirst) takeOver()
      read(JSON.parse(event.data as string) as Message, isFirst)
    }
    socket.onclose = ({ code }) => lost(code)

    /** From now on this connection gives the news, and an older one is done. */
    function takeOver() {
      clearActiveTimers()
      const old = active
      active = socket
      next = null
      refused = null
      old?.close()
      activeTimers = [
        window.setTimeout(() => (tries = 0), GOOD_AFTER),
        window.setTimeout(check, CHECK_EVERY),
      ]
      window.clearTimeout(renewTimer)
      if (login) {
        // The old connection stays until the new one speaks.
        renewTimer = window.setTimeout(start, Math.max(30 * SECOND, login.lasts - RENEW_BEFORE))
      }
    }

    function check() {
      if (socket !== active) return
      watch()
      activeTimers.push(window.setTimeout(check, CHECK_EVERY))
      // While it is paused, the server has no state to send.
      if (status === 'paused') return
      const silence = window.setTimeout(() => lost(0), ANSWER_TIME)
      activeTimers.push(silence)
      socket.addEventListener('message', () => window.clearTimeout(silence), { once: true })
    }

    function lost(code: number) {
      window.clearTimeout(giveUp)
      if (!isOurs()) return
      const wasActive = socket === active
      if (wasActive) {
        active = null
        clearActiveTimers()
      } else {
        next = null
      }
      socket.close()
      if (code === LOGIN_ENDED) refused = login?.token ?? null
      // A new connection failed, but the old one still works.
      if (active) return
      setStatus('off')
      if (FINAL_CODES.includes(code)) isOver = true
      if (code === TOO_MANY_MESSAGES) notBefore = Date.now() + LIMIT_WAIT * (1 + Math.random() / 2)
      if (!next) retry()
    }
  }

  function read(message: Message, isFirst: boolean) {
    if (message.type === 'paused') return setStatus('paused')
    if (message.type !== 'state' && message.type !== 'tables') return
    const old = tables
    tables = new Map(message.type === 'state' ? [] : old)
    message.tables.forEach(({ id, busy }) => tables.set(id, busy))
    const isSame =
      status === 'live' && JSON.stringify([...old]) === JSON.stringify([...tables])
    if (isFirst || !isSame) onTables(tables, isFirst)
    setStatus('live')
  }

  /** The page was hidden or shown, or the network went away or came back. */
  function onChange() {
    if (!isWanted()) return drop()
    if (active || next) return
    window.clearTimeout(retryTimer)
    retryTimer = window.setTimeout(start, Math.max(0, notBefore - Date.now()))
  }

  document.addEventListener('visibilitychange', onChange)
  window.addEventListener('online', onChange)
  window.addEventListener('offline', onChange)
  // A moment later, so that a page that closes at once opens nothing.
  retryTimer = window.setTimeout(start)

  return () => {
    isOver = true
    document.removeEventListener('visibilitychange', onChange)
    window.removeEventListener('online', onChange)
    window.removeEventListener('offline', onChange)
    drop()
  }
}
