import { useState } from 'react'
import { useAuth } from '../auth/authContext'
import { LoginForm } from '../auth/LoginForm'
import { RegisterForm } from '../auth/RegisterForm'
import { Button } from '../components/Button'
import './AccountPanel.css'

interface Props {
  title: string
  text: string
}

/** Sign in or sign up without leaving the page, so the table stays ours. */
export function AccountPanel({ title, text }: Props) {
  const { status, retry } = useAuth()
  const [isNew, setIsNew] = useState(false)
  const [notice, setNotice] = useState<string>()

  if (status === 'loading') return <p role="status">Checking your login…</p>
  if (status === 'error') {
    return (
      <div className="form" role="alert">
        <h1>We cannot check your login</h1>
        <p>The server did not answer. You are still signed in on this device.</p>
        <Button onClick={retry}>Try again</Button>
      </div>
    )
  }

  const heading = (
    <>
      <h1>{title}</h1>
      <p>{text}</p>
      <div className="account-choice" role="group" aria-label="Do you have an account?">
        <button type="button" aria-pressed={!isNew} onClick={() => setIsNew(false)}>
          I have an account
        </button>
        <button type="button" aria-pressed={isNew} onClick={() => setIsNew(true)}>
          I am new here
        </button>
      </div>
    </>
  )
  return isNew ? (
    <RegisterForm
      heading={heading}
      startRole="guest"
      canChooseRole={false}
      onNeedsLogin={(message) => {
        setNotice(message)
        setIsNew(false)
      }}
    />
  ) : (
    <LoginForm heading={heading} notice={notice} />
  )
}
