import { PALETTE, PIXEL_ART, type StickerName } from './pixelArt'

interface Props {
  name: StickerName
  /** Width in pixels. The height follows the drawing. */
  size?: number
  /** Only needed when no text next to it says the same thing. */
  label?: string
}

/** Tiny pixel art, drawn as SVG squares so it stays sharp. */
export function PixelSticker({ name, size = 40, label }: Props) {
  const rows = PIXEL_ART[name]
  const columns = rows[0].length
  return (
    <svg
      viewBox={`0 0 ${columns} ${rows.length}`}
      width={size}
      height={(size * rows.length) / columns}
      shapeRendering="crispEdges"
      style={{ flex: 'none' }}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {rows.flatMap((row, y) =>
        [...row].map(
          (key, x) =>
            key !== '.' && (
              <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={PALETTE[key]} />
            ),
        ),
      )}
    </svg>
  )
}
