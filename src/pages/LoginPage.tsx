import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation } from 'react-router'
import { ApiError, toApiError } from '../api/errors'
import { useAuth } from '../auth/authContext'
import { Button } from '../components/Button'
import { Field } from '../components/Field'
import { FormAlert } from '../components/FormAlert'
import { PageShell } from '../components/PageShell'
import './forms.css'

/** Other pages can send these along when they open the login page. */
interface LoginState {
  /** Page to go back to after login. */
  from?: string
  notice?: string
}

export function LoginPage() {
  const { user, login } = useAuth()
  const state = useLocation().state as LoginState | null
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<ApiError | null>(null)
  const [busy, setBusy] = useState(false)

  // Also runs right after a login, because then the user is known.
  if (user) {
    const home = user.role === 'manager' ? '/manage/restaurant' : '/'
    return <Navigate to={state?.from ?? home} replace />
  }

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
    <PageShell title="Sign in">
      <form className="form" onSubmit={submit}>
        <h1>Welcome back</h1>
        {error ? (
          <FormAlert tone="error">{error.message}</FormAlert>
        ) : (
          state?.notice && <FormAlert tone="success">{state.notice}</FormAlert>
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
        <p>
          New here? <Link to="/register">Create an account</Link>
        </p>
      </form>
    </PageShell>
  )
}
