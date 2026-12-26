import { useEffect, useRef } from 'react'

/** After a failed save, move focus to the first field that has a problem. */
export function useFocusFirstError(error: unknown) {
  const formRef = useRef<HTMLFormElement>(null)
  useEffect(() => {
    if (!error) return
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [error])
  return formRef
}
