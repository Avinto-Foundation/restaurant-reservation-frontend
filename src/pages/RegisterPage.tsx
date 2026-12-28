import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { useAuth } from '../auth/authContext'
import { RegisterForm } from '../auth/RegisterForm'
import { PageShell } from '../components/PageShell'

export function RegisterPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()

  if (user) {
    return <Navigate to={user.role === 'manager' ? '/manage/restaurant' : '/'} replace />
  }

  return (
    <PageShell title="Create an account">
      <RegisterForm
        heading={<h1>Pull up a chair</h1>}
        startRole={params.get('role') === 'manager' ? 'manager' : 'guest'}
        canChooseRole
        onNeedsLogin={(notice) => navigate('/login', { state: { notice } })}
      >
        <p>
          Already have an account? <Link to="/login">Sign in</Link>
        </p>
      </RegisterForm>
    </PageShell>
  )
}
