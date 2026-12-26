import type { ReactNode } from 'react'
import './Chip.css'

interface Props {
  tone?: 'plain' | 'on' | 'butter' | 'sage'
  children: ReactNode
}

/** A small rounded label. */
export function Chip({ tone = 'plain', children }: Props) {
  return <span className={`chip chip-${tone}`}>{children}</span>
}
