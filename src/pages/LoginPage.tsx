import { useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { isValidEmail } from '../auth/validation'
import { AuthShell } from '../components/AuthShell'
import { AlertIcon, LockIcon, MailIcon, SpinnerIcon } from '../components/icons'
import { PasswordField } from '../components/PasswordField'
import { TextField } from '../components/TextField'

export default function LoginPage() {
  const { signIn } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  const emailRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return

    const errors: { email?: string; password?: string } = {}
    if (!email.trim()) errors.email = 'Enter your email address.'
    else if (!isValidEmail(email)) errors.email = 'Enter a valid email, like name@example.com.'
    if (!password) errors.password = 'Enter your password.'
    setFieldErrors(errors)
    setFormError(null)
    if (errors.email) return emailRef.current?.focus()
    if (errors.password) return passwordRef.current?.focus()

    if (!navigator.onLine) {
      setFormError('You’re offline. Connect to the internet to log in.')
      setAttempt((n) => n + 1)
      return
    }

    setSubmitting(true)
    const { error } = await signIn(email.trim(), password)
    setSubmitting(false)
    if (error) {
      setFormError(error)
      setAttempt((n) => n + 1)
      passwordRef.current?.focus()
    }
    // On success the auth listener fires and <GuestOnly> redirects to the home screen.
  }

  return (
    <AuthShell>
      <h1 className="text-[34px] font-bold leading-[1.05] tracking-[-0.025em] text-ink">
        Welcome back
      </h1>
      <p className="mt-2.5 text-balance text-[17px] text-ink-soft">
        Log in to order, reorder and track your deliveries.
      </p>

      <form onSubmit={handleSubmit} noValidate className="mt-8 space-y-5">
        <TextField
          ref={emailRef}
          label="Email"
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="name@example.com"
          leading={<MailIcon className="size-5" />}
          autoFocus
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={fieldErrors.email}
        />
        <PasswordField
          ref={passwordRef}
          label="Password"
          name="password"
          autoComplete="current-password"
          placeholder="Your password"
          leading={<LockIcon className="size-5" />}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={fieldErrors.password}
        />

        {formError && (
          <div
            key={attempt}
            role="alert"
            className="shake flex items-start gap-2.5 rounded-xl border border-tomato-700/25 bg-tomato-700/[0.07] px-4 py-3 text-[15px] text-tomato-700"
          >
            <AlertIcon className="mt-0.5 size-5 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <button type="submit" disabled={submitting} className="btn-primary">
          {submitting ? (
            <>
              <SpinnerIcon className="size-5" />
              Logging in…
            </>
          ) : (
            'Log in'
          )}
        </button>
      </form>

      <p className="mt-8 text-center text-[16px] text-ink-soft">
        New to DailyBasket?{' '}
        <Link to="/signup" className="link">
          Create an account
        </Link>
      </p>
    </AuthShell>
  )
}
