import type { ApiError } from '../api/errors'

/** Trying again later can help: too busy, too many tries, or no connection. */
export const isTemporary = ({ status }: ApiError) =>
  status === 0 || status === 429 || status >= 500

/** Kind words for a problem. */
export function explain(error: ApiError): { title: string; text: string } {
  if (error.status === 429) {
    return {
      title: 'One moment, please',
      text: 'That was a lot of tries in a short time. Wait a minute, then try again.',
    }
  }
  if (error.code === 'provider_unavailable') {
    return { title: 'The payment page does not answer', text: error.message }
  }
  if (error.status >= 500) {
    return {
      title: 'Please try again in a moment',
      text: 'Our kitchen is very busy right now. Nothing you entered is lost.',
    }
  }
  if (error.status === 0) {
    return {
      title: 'Please try again in a moment',
      text: 'We cannot reach Sweetable. Check your connection. Nothing you entered is lost.',
    }
  }
  return { title: 'That did not work', text: error.message }
}
