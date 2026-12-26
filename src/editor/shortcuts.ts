export type Command =
  | { type: 'undo' | 'redo' | 'copy' | 'paste' | 'duplicate' | 'delete' | 'all' | 'clear' | 'save' }
  | { type: 'move'; x: number; y: number }
  | { type: 'turn'; degrees: number }

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}

/** Typing in a field. A checkbox is not typing. */
function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target instanceof HTMLInputElement) {
    return !['checkbox', 'radio', 'button', 'file'].includes(target.type)
  }
  return target.isContentEditable || target.matches('textarea, select')
}

/** What a key press means in the editor, or null. */
export function commandOf(event: KeyboardEvent): Command | null {
  if (document.querySelector('dialog[open]')) return null
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key
  const isControl = event.ctrlKey || event.metaKey
  if (isControl && key === 's') return { type: 'save' }
  if (isTyping(event.target) || (event.altKey && !ARROWS[key])) return null

  if (isControl) {
    if (key === 'z') return { type: event.shiftKey ? 'redo' : 'undo' }
    if (key === 'y') return { type: 'redo' }
    if (key === 'c') return window.getSelection()?.toString() ? null : { type: 'copy' }
    if (key === 'v') return { type: 'paste' }
    if (key === 'd') return { type: 'duplicate' }
    if (key === 'a') return { type: 'all' }
    return null
  }
  if (event.altKey) return null
  if (ARROWS[key]) {
    const step = event.shiftKey ? 0.1 : 0.5
    return { type: 'move', x: ARROWS[key][0] * step, y: ARROWS[key][1] * step }
  }
  if (key === 'r') return { type: 'turn', degrees: event.shiftKey ? -45 : 45 }
  if (key === 'Delete' || key === 'Backspace') return { type: 'delete' }
  if (key === 'Escape') return { type: 'clear' }
  return null
}
