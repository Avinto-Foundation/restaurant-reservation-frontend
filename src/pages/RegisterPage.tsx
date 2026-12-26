import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { authApi } from '../api/auth'
import { toApiError, type ApiError } from '../api/errors'
import type { RegisterInput } from '../api/types'
import { useAuth } from '../auth/authContext'
import { Button } from '../components/Button'
import { Field } from '../components/Field'
import { FormAlert } from '../components/FormAlert'
import { PageShell } from '../components/PageShell'
import { PixelSticker } from '../components/PixelSticker'
import { useFocusFirstError } from './useFocusFirstError'
import './forms.css'

const ROLES = [
  { value: 'guest', title: 'Guest', text: 'I want to book tables', sticker: 'free' },
  { value: 'manager', title: 'Manager', text: 'I run a restaurant', sticker: 'cup' },
] as const

export function RegisterPage() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [values, setValues] = useState<RegisterInput>({
    email: '',
    full_name: '',
    password: '',
    phone: '',
    role: params.get('role') === 'manager' ? 'manager' : 'guest',
  })
  const [error, setError] = useState<ApiError | null>(null)
  const [busy, setBusy] = useState(false)
  const formRef = useFocusFirstError(error)

  if (user) {
    return <Navigate to={user.role === 'manager' ? '/manage/restaurant' : '/'} replace />
  }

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
      navigate('/login', { state: { notice: 'Your account is ready. Please sign in.' } })
    }
  }

  return (
    <PageShell title="Create an account">
      <form className="form" onSubmit={submit} ref={formRef}>
        <h1>Pull up a chair</h1>
        {error && <FormAlert tone="error">{error.message}</FormAlert>}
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
        <p>
          Already have an account? <Link to="/login">Sign in</Link>
        </p>
      </form>
    </PageShell>
  )
}
