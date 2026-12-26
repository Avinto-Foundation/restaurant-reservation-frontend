import { useId, type ComponentProps } from 'react'
import './Field.css'

interface Extra {
  label: string
  hint?: string
  error?: string
}

type InputProps = ComponentProps<'input'> & Extra & { multiline?: false }
type TextareaProps = ComponentProps<'textarea'> & Extra & { multiline: true }

/** A label, an input, and its hint and error, connected for screen readers. */
export function Field({ label, hint, error, ...rest }: InputProps | TextareaProps) {
  const id = useId()
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`]
    .filter(Boolean)
    .join(' ')
  const shared = {
    id,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': describedBy || undefined,
  }

  const { multiline, ...props } = rest
  const control = multiline ? (
    <textarea
      {...(props as ComponentProps<'textarea'>)}
      {...shared}
      className="field-control"
    />
  ) : (
    <input
      {...(props as ComponentProps<'input'>)}
      {...shared}
      className="field-control"
    />
  )

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {control}
      {hint && (
        <p id={`${id}-hint`} className="small muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="field-error">
          {error}
        </p>
      )}
    </div>
  )
}
