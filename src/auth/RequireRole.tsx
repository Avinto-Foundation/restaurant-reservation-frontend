import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import type { Role } from '../api/types'
import { Button, ButtonLink } from '../components/Button'
import { MessagePage } from '../components/MessagePage'
import { useAuth } from './authContext'

/**
 * Shows the page only to one role. This is for a clear screen, not for
 * security: the server checks the role again on every request.
 */
export function RequireRole({ role, children }: { role: Role; children: ReactNode }) {
  const { status, user, retry } = useAuth()
  const location = useLocation()

  if (status === 'loading') {
    return <MessagePage title="One moment" text="Checking your login." sticker="held" />
  }
  if (status === 'error') {
    return (
      <MessagePage
        title="We cannot check your login"
        text="The server did not answer. You are still logged in on this device."
        sticker="booked"
      >
        <Button onClick={retry}>Try again</Button>
      </MessagePage>
    )
  }
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }
  if (user.role !== role) {
    return (
      <MessagePage
        title={`This page is for ${role}s`}
        text={`You are logged in as ${user.email}, which is a ${user.role} account.`}
        sticker="blocked"
      >
        <ButtonLink to="/">Go to the home page</ButtonLink>
      </MessagePage>
    )
  }
  return children
}
