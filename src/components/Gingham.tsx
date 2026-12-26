import { useId } from 'react'
import { Scallop } from './Scallop'
import './Gingham.css'

const COLORS = [
  'rgba(107,111,58,.62)',
  'rgba(244,169,190,.75)',
  'rgba(169,164,76,.62)',
]

interface Props {
  /** Width of one stripe in pixels. */
  cell?: number
  /** Colour below the cloth. Adds a wavy bottom edge. */
  foot?: string
}

/** The picnic cloth: diagonal stripes in two directions. Fills its parent. */
export function Gingham({ cell = 46, foot }: Props) {
  const id = useId()
  // Three colours, each with a gap of one cell, repeat after six cells.
  const tile = cell * 6
  const stripes = COLORS.flatMap((color, i) =>
    [i * 2 * cell, i * 2 * cell - tile].map((x) => ({ color, x })),
  )
  return (
    <div className="gingham" aria-hidden="true">
      <svg>
        <defs>
          <pattern id={id} width={tile} height={tile} patternUnits="userSpaceOnUse">
            {stripes.map(({ color, x }) => (
              <g key={x} fill={color}>
                <path d={`M${x} 0h${cell}l${tile} ${tile}h${-cell}z`} />
                <path d={`M${x + tile} 0h${cell}l${-tile} ${tile}h${-cell}z`} />
              </g>
            ))}
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${id})`} />
      </svg>
      {foot && <Scallop color={foot} />}
    </div>
  )
}
