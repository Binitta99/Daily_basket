import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { clearUserData } from '../lib/clearUserData'
import { AuthContext } from './auth-context'
import { friendlyAuthError } from './errors'
import type {
  AuthContextValue,
  Profile,
  SignInResult,
  SignUpInput,
  SignUpResult,
} from './types'

/** The profile fetched for one specific user, so a stale row is never shown to the next user. */
interface LoadedProfile {
  userId: string
  profile: Profile | null
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [loaded, setLoaded] = useState<LoadedProfile | null>(null)

  // 1. Keep `session` in sync with Supabase (login, logout, token refresh, email-link sign-in).
  //    Don't await other Supabase calls inside this callback, it can deadlock the client.
  const lastUserId = useRef<string | null>(null)
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      const nextId = next?.user.id ?? null
      // Session ended (logout, expiry, logout in another tab), or a DIFFERENT account
      // took over the shared session (login in another tab): wipe the old user's saved data
      if (event === 'SIGNED_OUT' || (lastUserId.current && nextId && nextId !== lastUserId.current)) {
        clearUserData()
      }
      lastUserId.current = nextId
      setSession(next)
      setLoading(false)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  // 2. Load the matching row from public.profiles whenever the signed-in user changes.
  const user = session?.user ?? null
  const userId = user?.id
  useEffect(() => {
    if (!userId) return
    let cancelled = false
    supabase
      .from('profiles')
      .select('id, full_name, role, created_at')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return
        if (error) console.error('Could not load profile:', error.message)
        setLoaded({ userId, profile: (data as Profile | null) ?? null })
      })
    return () => {
      cancelled = true
    }
  }, [userId])

  const profile = loaded && loaded.userId === userId ? loaded.profile : null
  const profileLoading = Boolean(userId) && loaded?.userId !== userId

  const signIn = useCallback(
    async (email: string, password: string): Promise<SignInResult> => {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      return { error: error ? friendlyAuthError(error) : null }
    },
    [],
  )

  const signUp = useCallback(
    async ({ fullName, email, password }: SignUpInput): Promise<SignUpResult> => {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          // Read by the handle_new_user() trigger and copied into profiles.full_name.
          data: { full_name: fullName },
          emailRedirectTo: window.location.origin,
        },
      })
      if (error) return { error: friendlyAuthError(error), needsConfirmation: false }

      // With email confirmation on, Supabase hides duplicates by returning a user with no identities.
      if (data.user && data.user.identities?.length === 0) {
        return {
          error: 'An account with this email already exists. Log in instead.',
          needsConfirmation: false,
        }
      }
      return { error: null, needsConfirmation: !data.session }
    },
    [],
  )

  const signOut = useCallback(async () => {
    // "local" ends this device's session only, and still works with no network.
    clearUserData()
    await supabase.auth.signOut({ scope: 'local' })
  }, [])

  const value = useMemo<AuthContextValue>(() => {
    const metaName = user?.user_metadata?.full_name as string | undefined
    const displayName =
      profile?.full_name?.trim() ||
      metaName?.trim() ||
      user?.email?.split('@')[0] ||
      'there'
    return {
      session,
      user,
      profile,
      isAdmin: profile?.role === 'admin',
      loading,
      profileLoading,
      displayName,
      signIn,
      signUp,
      signOut,
    }
  }, [session, user, profile, loading, profileLoading, signIn, signUp, signOut])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
