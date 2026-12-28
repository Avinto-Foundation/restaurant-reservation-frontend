import { Link, Navigate, useLocation } from 'react-router'
import { useAuth } from '../auth/authContext'
import { LoginForm } from '../auth/LoginForm'
import { PageShell } from '../components/PageShell'

/** Other pages can send these along when they open the login page. */
interface LoginState {
  /** Page to go back to after login. */
  from?: string
  notice?: string
}

export function LoginPage() {
  const { user } = useAuth()
  const state = useLocation().state as LoginState | null

  // Also runs right after a login, because then the user is known.
  if (user) {
    const home = user.role === 'manager' ? '/manage/restaurant' : '/'
    return <Navigate to={state?.from ?? home} replace />
  }

  return (
    <PageShell title="Sign in">
      <LoginForm heading={<h1>Welcome back</h1>} notice={state?.notice}>
        <p>
          New here? <Link to="/register">Create an account</Link>
        </p>
      </LoginForm>
    </PageShell>
  )
}
