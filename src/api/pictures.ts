// The same rules as the server, so the manager hears about a problem at once.
export const PICTURE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_PICTURE_BYTES = 5 * 1024 * 1024

/** Says what is wrong with a picture, or '' when it is fine. */
export function pictureProblem(file: File): string {
  if (!PICTURE_TYPES.includes(file.type)) return 'Choose a JPG, PNG or WebP picture.'
  if (file.size > MAX_PICTURE_BYTES) return 'The picture must be 5 MB or smaller.'
  return ''
}
