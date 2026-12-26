import { useState } from 'react'
import { Field } from '../components/Field'

interface Props {
  label: string
  value: number
  min: number
  max: number
  /** Leave out to allow decimals. */
  whole?: boolean
  hint?: string
  /** Says why a number in range is still wrong, or ''. */
  check?: (value: number) => string
  onChange: (value: number) => void
}

/** Only good numbers reach the floor plan. A bad one stays here, with a reason. */
export function NumberField({ label, value, min, max, whole, hint, check, onChange }: Props) {
  // null: show the real value. Text: somebody is typing.
  const [text, setText] = useState<string | null>(null)

  function problemOf(input: string): string {
    const number = Number(input)
    if (!input.trim() || Number.isNaN(number)) return 'Type a number.'
    if (whole && !Number.isInteger(number)) return 'Type a whole number.'
    if (number < min || number > max) return `From ${min} to ${max}.`
    return number === value ? '' : (check?.(number) ?? '')
  }

  return (
    <Field
      label={label}
      type="number"
      min={min}
      max={max}
      step={whole ? 1 : 0.1}
      hint={hint}
      value={text ?? String(value)}
      error={text === null ? undefined : problemOf(text) || undefined}
      onChange={(event) => {
        const input = event.target.value
        setText(input)
        if (!problemOf(input) && Number(input) !== value) onChange(Number(input))
      }}
      onBlur={() => setText(null)}
    />
  )
}
