import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import './Dialog.css'

interface Props {
  title: string
  children: ReactNode
  /** The buttons, most important first. */
  actions: ReactNode
  /** Escape was pressed. */
  onClose: () => void
}

/**
 * A window over the page. The browser's own <dialog> keeps the focus inside
 * and gives it back to the right button afterwards.
 */
export function Dialog({ title, children, actions, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  // A layout effect closes it while it is still on the page. Later is too late
  // for the browser to give the focus back.
  useLayoutEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby={id}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      <h2 id={id}>{title}</h2>
      <div className="dialog-body">{children}</div>
      <div className="dialog-actions">{actions}</div>
    </dialog>
  )
}
