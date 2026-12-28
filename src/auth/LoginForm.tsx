import { useState, type FormEvent, type ReactNode } from 'react'
import { ApiError, toApiError } from '../api/errors'
import { Button } from '../components/Button'
import { Field } from '../components/Field'
import { FormAlert } from '../components/FormAlert'
import { useAuth } from './authContext'
import '../pages/forms.css'

interface Props {
  heading: ReactNode
  /** Good news from another page, such as "Your account is ready". */
  notice?: string
  /** Below the button, for example a link to the other form. */
  children?: ReactNode
}

/** After a login the user is known everywhere, so the page around it changes. */
export function LoginForm({ heading, notice, children }: Props) {
  const { login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<ApiError | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await login(email, password)
    } catch (caught) {
      const problem = toApiError(caught)
      setError(
        problem.status === 401
          ? new ApiError(401, 'That email and password do not match.')
          : problem,
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="form" onSubmit={submit}>
      {heading}
      {error ? (
        <FormAlert tone="error">{error.message}</FormAlert>
      ) : (
        notice && <FormAlert tone="success">{notice}</FormAlert>
      )}
      <Field
        label="Email"
        type="email"
        autoComplete="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        error={error?.fields.email}
      />
      <Field
        label="Password"
        type="password"
        autoComplete="current-password"
        required
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        error={error?.fields.password}
      />
      <Button type="submit" size="large" busy={busy}>
        {busy ? 'Signing in…' : 'Sign in'}
      </Button>
      {children}
    </form>
  )
}
