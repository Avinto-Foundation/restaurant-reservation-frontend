import type { ReactNode } from 'react'
import { PageShell } from './PageShell'
import { PixelSticker } from './PixelSticker'
import type { StickerName } from './pixelArt'

interface Props {
  title: string
  text: string
  sticker: StickerName
  /** What the visitor can do next. */
  children?: ReactNode
}

/** A whole page with one message, such as "not found". */
export function MessagePage({ title, text, sticker, children }: Props) {
  return (
    <PageShell title={title}>
      <div className="message">
        <PixelSticker name={sticker} size={64} />
        <h1>{title}</h1>
        <p role="status">{text}</p>
        {children}
      </div>
    </PageShell>
  )
}
