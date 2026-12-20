import { useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { isValidEmail, MIN_PASSWORD_LENGTH } from '../auth/validation'
import { AuthShell } from '../components/AuthShell'
import { AlertIcon, LockIcon, MailIcon, SpinnerIcon, UserIcon } from '../components/icons'
import { PasswordField } from '../components/PasswordField'
import { TextField } from '../components/TextField'

interface FieldErrors {
  fullName?: string
  email?: string
  password?: string
}

export default function SignupPage() {
  const { signUp } = useAuth()
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  const [confirmationSentTo, setConfirmationSentTo] = useState<string | null>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  const emailRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return

    const errors: FieldErrors = {}
    if (fullName.trim().length < 2) errors.fullName = 'Enter your name so we know who to deliver to.'
    if (!email.trim()) errors.email = 'Enter your email address.'
    else if (!isValidEmail(email)) errors.email = 'Enter a valid email, like name@example.com.'
    if (password.length < MIN_PASSWORD_LENGTH) {
      errors.password = `Use at least ${MIN_PASSWORD_LENGTH} characters.`
    }
    setFieldErrors(errors)
    setFormError(null)
    if (errors.fullName) return nameRef.current?.focus()
    if (errors.email) return emailRef.current?.focus()
    if (errors.password) return passwordRef.current?.focus()

    if (!navigator.onLine) {
      setFormError('You’re offline. Connect to the internet to create your account.')
      setAttempt((n) => n + 1)
      return
    }

    setSubmitting(true)
    const result = await signUp({
      fullName: fullName.trim(),
      email: email.trim(),
      password,
    })
    setSubmitting(false)

    if (result.error) {
      setFormError(result.error)
      setAttempt((n) => n + 1)
      return
    }
    if (result.needsConfirmation) setConfirmationSentTo(email.trim())
    // Otherwise a session already exists and <GuestOnly> redirects to the home screen.
  }

  if (confirmationSentTo) {
    return (
      <AuthShell>
        <div className="grid size-14 place-items-center rounded-2xl bg-leaf-100 text-leaf-600">
          <MailIcon className="size-7" />
        </div>
        <h1 className="mt-6 text-[34px] font-bold leading-[1.05] tracking-[-0.025em] text-ink">
          Check your inbox
        </h1>
        <p className="mt-3 text-[17px] text-ink-soft">
          We sent a confirmation link to{' '}
          <strong className="break-all font-semibold text-ink">{confirmationSentTo}</strong>. Open
          it to finish creating your account, then log in.
        </p>
        <Link to="/login" className="btn-primary mt-8">
          Go to log in
        </Link>
        <p className="mt-6 text-[15px] text-ink-soft">
          Nothing arrived? Check your spam folder, or{' '}
          <button type="button" className="link" onClick={() => setConfirmationSentTo(null)}>
            try a different email
          </button>
          .
        </p>
      </AuthShell>
    )
  }

  return (
    <AuthShell>
      <h1 className="text-[34px] font-bold leading-[1.05] tracking-[-0.025em] text-ink">
        Create your account
      </h1>
      <p className="mt-2.5 text-balance text-[17px] text-ink-soft">
        It takes a minute. Then your morning order is one tap away.
      </p>

      <form onSubmit={handleSubmit} noValidate className="mt-8 space-y-5">
        <TextField
          ref={nameRef}
          label="Full name"
          name="name"
          autoComplete="name"
          placeholder="Your name"
          leading={<UserIcon className="size-5" />}
          autoFocus
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          error={fieldErrors.fullName}
        />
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
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={fieldErrors.email}
        />
        <PasswordField
          ref={passwordRef}
          label="Password"
          name="new-password"
          autoComplete="new-password"
          placeholder="Create a password"
          leading={<LockIcon className="size-5" />}
          showStrength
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
              Creating account…
            </>
          ) : (
            'Create account'
          )}
        </button>
      </form>

      <p className="mt-8 text-center text-[16px] text-ink-soft">
        Already have an account?{' '}
        <Link to="/login" className="link">
          Log in
        </Link>
      </p>
    </AuthShell>
  )
}
