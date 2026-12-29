import { Link, Navigate, useLocation } from 'react-router'
import type { Role } from '../api/types'
import { useAuth } from '../auth/authContext'
import { LoginForm } from '../auth/LoginForm'
import { PageShell } from '../components/PageShell'

/** Other pages can send these along when they open the login page. */
interface LoginState {
  /** Page to go back to after login. */
  from?: string
  notice?: string
}

/** Where each role starts after a login. */
const HOMES: Record<Role, string> = { guest: '/', manager: '/manage/restaurant', staff: '/staff' }

export function LoginPage() {
  const { user } = useAuth()
  const state = useLocation().state as LoginState | null

  // Also runs right after a login, because then the user is known.
  if (user) {
    return <Navigate to={state?.from ?? HOMES[user.role]} replace />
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
