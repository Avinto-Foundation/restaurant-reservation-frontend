import { ApiError, errorFromResponse } from './errors'
import { tokens } from './tokens'

const BASE_URL = import.meta.env.VITE_API_URL?.replace(/\/+$/, '')

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
  /** A plain object is sent as JSON; FormData is used for pictures. */
  body?: object
  /** Send the login token. Public endpoints leave this off. */
  auth?: boolean
  signal?: AbortSignal
}

async function send(
  path: string,
  { method = 'GET', body, signal }: RequestOptions,
  accessToken: string | null,
): Promise<Response> {
  if (!BASE_URL) {
    throw new ApiError(
      0,
      'VITE_API_URL is missing. Copy .env.example to .env and restart.',
    )
  }
  const headers = new Headers({ Accept: 'application/json' })
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`)

  const isForm = body instanceof FormData
  // For FormData the browser must set Content-Type itself.
  if (body && !isForm) headers.set('Content-Type', 'application/json')

  try {
    return await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      body: isForm ? body : body && JSON.stringify(body),
      signal,
    })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new ApiError(
      0,
      'We cannot reach Sweetable. Check your connection and try again.',
    )
  }
}

/** The API writes its own address in picture links. Visitors of the demo cannot open that. */
function toDemoMedia(_key: string, value: unknown): unknown {
  const media = 'http://127.0.0.1:8000/media/'
  return typeof value === 'string' && value.startsWith(media)
    ? value.replace(media, '/media/')
    : value
}

async function readBody(response: Response): Promise<unknown> {
  const text = await response.text()
  if (!text) return null
  try {
    return JSON.parse(text, import.meta.env.MODE === 'demo' ? toDemoMedia : undefined)
  } catch {
    return null // For example an HTML error page.
  }
}

let onSessionExpired: () => void = () => {}

/** The login state listens here, so it can show the user as logged out. */
export function setSessionExpiredHandler(handler: () => void) {
  onSessionExpired = handler
}

/** The server's clock minus ours, as far as we know. A device can be wrong. */
let clockGap = 0

/** When a token starts and ends, in milliseconds. It is not checked here. */
function readTimes(token: string): { starts: number; ends: number } {
  try {
    const text = atob(token.split('.')[1].replaceAll('-', '+').replaceAll('_', '/'))
    const { iat, exp } = JSON.parse(text) as { iat: number; exp: number }
    return { starts: iat * 1000, ends: exp * 1000 }
  } catch {
    return { starts: Date.now(), ends: 0 }
  }
}

let refreshing: Promise<string> | null = null

async function refreshAccessToken(): Promise<string> {
  const refresh = tokens.refresh()
  if (!refresh) throw new ApiError(401, 'Please log in again.')

  const response = await send(
    '/auth/refresh/',
    { method: 'POST', body: { refresh } },
    null,
  )
  const body = await readBody(response)
  const stillSameLogin = tokens.refresh() === refresh
  if (response.ok && stillSameLogin) {
    const { access } = body as { access: string }
    clockGap = readTimes(access).starts - Date.now()
    tokens.saveAccess(access)
    return access
  }
  // Only a real "no" ends the login. A server problem (5xx) does not.
  if (response.status === 401 && stillSameLogin) {
    tokens.clear()
    onSessionExpired()
  }
  if (response.ok || response.status === 401) {
    throw new ApiError(401, 'Your login has ended. Please log in again.')
  }
  throw errorFromResponse(response.status, body)
}

/** Requests that fail at the same time share one refresh. */
function getFreshToken(oldToken: string | null): Promise<string> {
  const current = tokens.access()
  if (current && current !== oldToken) return Promise.resolve(current)
  refreshing ??= refreshAccessToken().finally(() => {
    refreshing = null
  })
  return refreshing
}

/**
 * A token for the live updates, which cannot repeat a request after a 401. It is
 * a new one when ours ends within two minutes, or when the server refused it.
 */
export async function getLiveToken(refused: string | null) {
  let token = tokens.access()
  const lasts = () => (token ? readTimes(token).ends - Date.now() - clockGap : 0)
  if (!token || token === refused || lasts() < 120_000) token = await getFreshToken(token)
  return { token, lasts: lasts() }
}

export const request = async <T>(path: string, options?: RequestOptions): Promise<T> =>
  (await requestWithHeaders<T>(path, options)).body

/** For the few answers that also say something in a header. */
export async function requestWithHeaders<T>(
  path: string,
  options: RequestOptions = {},
): Promise<{ body: T; headers: Headers }> {
  const token = options.auth ? tokens.access() : null
  let response = await send(path, options, token)

  if (response.status === 401 && options.auth) {
    // The access token lasts 30 minutes. Get a new one and try once more.
    response = await send(path, options, await getFreshToken(token))
  }

  const body = await readBody(response)
  if (!response.ok) throw errorFromResponse(response.status, body)
  return { body: body as T, headers: response.headers }
}
