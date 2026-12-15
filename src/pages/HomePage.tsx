import { useState } from 'react'
import { useAuth } from '../auth/useAuth'
import { LogOutIcon, MoonIcon, SunIcon } from '../components/icons'
import { Logo } from '../components/Logo'

/**
 * Placeholder landing screen after login. It proves the session and the profiles row are
 * connected. Replace the body with the real home screen (categories, offers, search).
 */
export default function HomePage() {
  const { user, profile, profileLoading, displayName, isAdmin, signOut } = useAuth()
  const [hour] = useState(() => new Date().getHours())
  const [signingOut, setSigningOut] = useState(false)

  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const Icon = hour >= 5 && hour < 18 ? SunIcon : MoonIcon
  const firstName = displayName.split(' ')[0]
  const memberSince = profile?.created_at
    ? new Date(profile.created_at).toLocaleDateString(undefined, {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : null

  async function handleSignOut() {
    setSigningOut(true)
    await signOut()
  }

  return (
    <div className="min-h-svh bg-leaf-50">
      <header className="sticky top-0 z-10 border-b border-line bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-5">
          <Logo />
          <div className="flex items-center gap-3">
            <span className="hidden text-[15px] font-medium text-ink sm:block">{displayName}</span>
            <span className="rounded-full bg-leaf-100 px-3 py-1 text-sm font-semibold capitalize text-leaf-700">
              {isAdmin ? 'Admin' : 'Customer'}
            </span>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-field px-4 text-[15px] font-semibold text-ink transition-colors hover:bg-leaf-50 disabled:opacity-60"
            >
              <LogOutIcon className="size-4" />
              Log out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 py-10">
        <section className="relative overflow-hidden rounded-3xl bg-forest-900 px-7 py-10 text-white sm:px-10">
          <span
            aria-hidden="true"
            className="absolute -right-16 -top-16 size-56 rounded-full bg-yolk-400 shadow-[0_0_0_26px_rgba(255,201,51,0.12),0_0_0_56px_rgba(255,201,51,0.06)]"
          />
          <Icon className="relative size-7 text-yolk-400" />
          <h1 className="relative mt-4 text-[34px] font-bold leading-[1.05] tracking-[-0.025em] sm:text-[44px]">
            {greeting}, {firstName}
          </h1>
          <p className="relative mt-3 max-w-md text-[17px] text-white/80">
            You’re signed in. Your categories, offers and past orders will show up here.
          </p>
        </section>

        <section aria-labelledby="account-heading" className="mt-8 rounded-3xl border border-line bg-white p-7 sm:p-8">
          <h2 id="account-heading" className="text-[22px] font-bold tracking-[-0.015em]">
            Your account
          </h2>
          <dl className="mt-5 grid gap-x-10 gap-y-5 sm:grid-cols-2">
            <Detail label="Name" value={profile?.full_name ?? displayName} loading={profileLoading} />
            <Detail label="Email" value={user?.email ?? ''} />
            <Detail
              label="Account type"
              value={profile?.role === 'admin' ? 'Admin' : 'Customer'}
              loading={profileLoading}
            />
            <Detail label="Member since" value={memberSince ?? '—'} loading={profileLoading} />
          </dl>
          {!profileLoading && !profile && (
            <p role="status" className="mt-6 rounded-xl bg-amber-100 px-4 py-3 text-[15px] text-amber-900">
              Signed in, but no row was found in the profiles table for this account. Check the
              signup trigger and the profiles read policy in Supabase.
            </p>
          )}
        </section>
      </main>
    </div>
  )
}

function Detail({ label, value, loading }: { label: string; value: string; loading?: boolean }) {
  return (
    <div>
      <dt className="text-sm text-ink-soft">{label}</dt>
      <dd className="mt-1 break-words text-[17px] font-semibold text-ink">
        {loading ? <span className="inline-block h-5 w-32 animate-pulse rounded bg-line" /> : value}
      </dd>
    </div>
  )
}
