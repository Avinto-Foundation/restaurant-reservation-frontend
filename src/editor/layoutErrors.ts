import type { ApiError } from '../api/errors'
import { piecesOf, type Layout } from './layout'

export interface LayoutErrors {
  /** Problems by piece id. */
  pieces: Record<string, string>
  /** What to say about the whole floor. */
  general: string
}

const FIELD_NAMES: Record<string, string> = {
  number: 'Number',
  min_guests: 'Fewest guests',
  max_guests: 'Most guests',
  features: 'Features',
  deposit: 'Deposit',
  rotation: 'Turn',
  width: 'Width',
  height: 'Depth',
  name: 'Name',
  label: 'Label',
}

const UUID = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/gi

const texts = (value: unknown): string[] => {
  if (typeof value === 'string') return [value]
  if (value && typeof value === 'object') return Object.values(value).flatMap(texts)
  return []
}

/** "Outside the floor: Table 3 (long id)." is easier to read without the id. */
export const withoutIds = (message: string) =>
  message.replace(new RegExp(` ?\\(${UUID.source}\\)`, 'gi'), '')

/**
 * Find out which pieces a refused save is about. The server answers in three
 * ways: a list in the order we sent, a table number, or an id in a sentence.
 */
export function readLayoutErrors(error: ApiError, sent: Layout): LayoutErrors {
  const pieces: Record<string, string> = {}
  const add = (id: string, message: string) => {
    pieces[id] = pieces[id] ? `${pieces[id]} ${message}` : message
  }
  const body = error.body
  if (error.status !== 400 || !body || typeof body !== 'object') {
    return { pieces, general: withoutIds(error.message) }
  }

  const general: string[] = []
  for (const [name, value] of Object.entries(body)) {
    const list = name === 'zones' || name === 'tables' || name === 'items' ? sent[name] : null
    const rows = Array.isArray(value) ? value : [value]
    rows.forEach((row: unknown, index) => {
      if (list && row && typeof row === 'object') {
        const piece = list[index]
        for (const [field, problem] of Object.entries(row)) {
          const label = FIELD_NAMES[field]
          const text = texts(problem).join(' ')
          if (piece) add(piece.id, label ? `${label}: ${text}` : text)
        }
        return
      }
      for (const text of texts(row)) {
        general.push(withoutIds(text))
        const ids = text.match(UUID)?.map((id) => id.toLowerCase()) ?? []
        const numbers = name === 'tables' ? (text.match(/\d+/g)?.map(Number) ?? []) : []
        for (const { type, value: piece } of piecesOf(sent)) {
          const isMeant =
            ids.includes(piece.id.toLowerCase()) ||
            (type === 'table' && numbers.includes(piece.number))
          if (!isMeant) continue
          add(piece.id, text.startsWith('Outside') ? 'This is outside the floor.' : withoutIds(text))
        }
      }
    })
  }
  const count = Object.keys(pieces).length
  return {
    pieces,
    general:
      general.join(' ') ||
      (count ? `${count} ${count === 1 ? 'piece needs' : 'pieces need'} a change.` : error.message),
  }
}
