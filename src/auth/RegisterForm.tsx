import { useState, type FormEvent, type ReactNode } from 'react'
import { authApi } from '../api/auth'
import { toApiError, type ApiError } from '../api/errors'
import type { RegisterInput } from '../api/types'
import { Button } from '../components/Button'
import { Field } from '../components/Field'
import { FormAlert } from '../components/FormAlert'
import { PixelSticker } from '../components/PixelSticker'
import { useFocusFirstError } from '../pages/useFocusFirstError'
import { useAuth } from './authContext'
import '../pages/forms.css'

const ROLES = [
  { value: 'guest', title: 'Guest', text: 'I want to book tables', sticker: 'free' },
  { value: 'manager', title: 'Manager', text: 'I run a restaurant', sticker: 'cup' },
] as const

interface Props {
  heading: ReactNode
  startRole: RegisterInput['role']
  /** false: only the start role is possible. */
  canChooseRole: boolean
  /** The account exists, but the login after it failed. */
  onNeedsLogin: (notice: string) => void
  children?: ReactNode
}

export function RegisterForm({
  heading,
  startRole,
  canChooseRole,
  onNeedsLogin,
  children,
}: Props) {
  const { login } = useAuth()
  const [values, setValues] = useState<RegisterInput>({
    email: '',
    full_name: '',
    password: '',
    phone: '',
    role: startRole,
  })
  const [error, setError] = useState<ApiError | null>(null)
  const [busy, setBusy] = useState(false)
  const formRef = useFocusFirstError(error)

  /** Everything a text field needs, by its name in the API. */
  const field = (name: 'email' | 'full_name' | 'password' | 'phone') => ({
    name,
    value: values[name],
    onChange: (e: { target: { value: string } }) =>
      setValues((old) => ({ ...old, [name]: e.target.value })),
    error: error?.fields[name],
  })

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await authApi.register(values)
    } catch (caught) {
      setError(toApiError(caught))
      setBusy(false)
      return
    }
    try {
      await login(values.email, values.password)
    } catch {
      // The account exists now, so do not ask the user to register again.
      onNeedsLogin('Your account is ready. Please sign in.')
    }
  }

  return (
    <form className="form" onSubmit={submit} ref={formRef}>
      {heading}
      {error && <FormAlert tone="error">{error.message}</FormAlert>}
      {canChooseRole && (
        <fieldset className="role-choice">
          <legend>I am a</legend>
          {ROLES.map((role) => (
            <label key={role.value}>
              <input
                type="radio"
                name="role"
                value={role.value}
                checked={values.role === role.value}
                onChange={() => setValues((old) => ({ ...old, role: role.value }))}
              />
              <span>
                <strong>{role.title}</strong>
                <span className="small muted">{role.text}</span>
              </span>
              <PixelSticker name={role.sticker} size={30} />
            </label>
          ))}
        </fieldset>
      )}
      <Field label="Full name" autoComplete="name" required {...field('full_name')} />
      <Field label="Email" type="email" autoComplete="email" required {...field('email')} />
      <Field label="Phone (optional)" type="tel" autoComplete="tel" {...field('phone')} />
      <Field
        label="Password"
        type="password"
        autoComplete="new-password"
        required
        minLength={8}
        maxLength={128}
        hint="At least 8 characters, and not only numbers."
        {...field('password')}
      />
      <Button type="submit" size="large" busy={busy}>
        {busy ? 'Creating your account…' : 'Create account'}
      </Button>
      {children}
    </form>
  )
}
