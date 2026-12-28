import { ApiError } from '../api/errors'

/** The longest that a guest waits before we say that something is wrong. */
export const LONGEST_WAIT_MS = 15_000

/** The answer, or a "please try again" problem when it takes too long. */
export function within<T>(answer: Promise<T>, ms = LONGEST_WAIT_MS): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(
      () => reject(new ApiError(0, 'Sweetable did not answer in time. Please try again.')),
      ms,
    )
    answer.then(resolve, reject).finally(() => window.clearTimeout(timer))
  })
}
