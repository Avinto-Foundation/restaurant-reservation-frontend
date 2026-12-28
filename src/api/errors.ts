/** Every failed request becomes one of these, with text we can show. */
export class ApiError extends Error {
  /** The HTTP status, or 0 when the server could not be reached. */
  readonly status: number
  /** Problems with single form fields, for example { email: "..." }. */
  readonly fields: Record<string, string>
  /** The whole answer, for pages that need more than one message per field. */
  readonly body: unknown

  constructor(
    status: number,
    message: string,
    fields: Record<string, string> = {},
    body: unknown = null,
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.fields = fields
    this.body = body
  }

  /** The backend's short name for the problem, such as "table_taken". */
  get code(): string {
    const code = (this.body as { code?: unknown } | null)?.code
    return typeof code === 'string' ? code : ''
  }
}

const DEFAULT_MESSAGES: Record<number, string> = {
  401: 'Please log in again.',
  403: 'You are not allowed to do this.',
  404: 'We could not find that.',
  409: 'This was already changed. Reload the page and try again.',
  413: 'That file is too big.',
  429: 'Too many tries. Please wait a moment.',
}

function toText(value: unknown): string {
  if (Array.isArray(value)) return value.map(toText).filter(Boolean).join(' ')
  if (value && typeof value === 'object') return toText(Object.values(value))
  return typeof value === 'string' ? value : ''
}

/**
 * Django sends { "detail": "..." } for general problems and
 * { "email": ["..."] } for field problems. Turn both into an ApiError.
 */
export function errorFromResponse(status: number, body: unknown): ApiError {
  const fallback =
    DEFAULT_MESSAGES[status] ??
    (status >= 500
      ? 'The server had a problem. Please try again soon.'
      : 'Something went wrong. Please try again.')

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return new ApiError(status, toText(body) || fallback, {}, body)
  }

  const { detail, non_field_errors, ...rest } = body as Record<string, unknown>
  const general = toText(detail) || toText(non_field_errors)
  if (status !== 400) return new ApiError(status, general || fallback, {}, body)

  const fields: Record<string, string> = {}
  for (const [name, value] of Object.entries(rest)) {
    const text = toText(value)
    if (text) fields[name] = text
  }
  const hasFields = Object.keys(fields).length > 0
  return new ApiError(
    status,
    general || (hasFields ? 'Please check the marked fields.' : fallback),
    fields,
    body,
  )
}

export function toApiError(error: unknown): ApiError {
  return error instanceof ApiError
    ? error
    : new ApiError(0, 'Something went wrong. Please try again.')
}
