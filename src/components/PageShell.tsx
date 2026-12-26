import type { ReactNode } from 'react'
import { Card } from './Card'
import { Gingham } from './Gingham'
import './PageShell.css'

interface Props {
  title: string
  width?: 'narrow' | 'wide'
  children: ReactNode
}

/** A card on a sage page with the picnic cloth behind it. */
export function PageShell({ title, width = 'narrow', children }: Props) {
  return (
    <div className="page-shell">
      <title>{`${title} | Sweetable`}</title>
      <div className="page-shell-cloth">
        <Gingham foot="var(--sage)" />
      </div>
      <div className={`page-shell-card page-shell-${width}`}>
        <Card>{children}</Card>
      </div>
    </div>
  )
}
