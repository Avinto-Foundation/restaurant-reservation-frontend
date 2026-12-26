import { useId } from 'react'
import './Gingham.css'

/** The wavy bottom edge of a cloth, in the colour of what comes below it. */
export function Scallop({ color = 'var(--paper)' }: { color?: string }) {
  const id = useId()
  return (
    <svg className="scallop" aria-hidden="true">
      <defs>
        <pattern id={id} width="56" height="19" patternUnits="userSpaceOnUse">
          <path d="M0 0A28 18 0 0 0 56 0V19H0Z" fill={color} />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  )
}
