import type { ComponentProps } from 'react'
import { Link } from 'react-router'
import './Button.css'

interface Look {
  variant?: 'solid' | 'light' | 'pink'
  size?: 'normal' | 'large'
}

const classNames = ({ variant = 'solid', size = 'normal' }: Look) =>
  `button button-${variant} button-${size}`

type ButtonProps = Omit<ComponentProps<'button'>, 'className'> &
  Look & {
    /** Working on it. The button keeps focus; the form must ignore clicks. */
    busy?: boolean
  }

export function Button({ variant, size, busy, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      className={classNames({ variant, size })}
      aria-disabled={busy || undefined}
    />
  )
}

type ButtonLinkProps = Omit<ComponentProps<typeof Link>, 'className'> & Look

/** Looks like a button, but goes to another page. */
export function ButtonLink({ variant, size, ...rest }: ButtonLinkProps) {
  return <Link {...rest} className={classNames({ variant, size })} />
}
