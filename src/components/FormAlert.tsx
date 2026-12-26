import type { ReactNode } from 'react'
import './FormAlert.css'

interface Props {
  tone: 'error' | 'success'
  children: ReactNode
}

/** Errors interrupt a screen reader; good news waits for its turn. */
export function FormAlert({ tone, children }: Props) {
  return (
    <div className={`form-alert form-alert-${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      {children}
    </div>
  )
}
