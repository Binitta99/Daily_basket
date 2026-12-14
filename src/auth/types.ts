import type { Session, User } from '@supabase/supabase-js'

export type Role = 'customer' | 'admin'

/** One row of public.profiles. */
export interface Profile {
  id: string
  full_name: string | null
  role: Role
  created_at: string
}

export interface SignInResult {
  error: string | null
}

export interface SignUpInput {
  fullName: string
  email: string
  password: string
}

export interface SignUpResult {
  error: string | null
  /** True when Supabase sent a confirmation email and no session exists yet. */
  needsConfirmation: boolean
}

export interface AuthContextValue {
  session: Session | null
  user: User | null
  /** The signed-in user's row from public.profiles (null while loading or if missing). */
  profile: Profile | null
  isAdmin: boolean
  /** True only while the very first session check runs. */
  loading: boolean
  /** True while the profile row for the signed-in user is being fetched. */
  profileLoading: boolean
  /** Profile name, then signup metadata, then the part of the email before @. */
  displayName: string
  signIn: (email: string, password: string) => Promise<SignInResult>
  signUp: (input: SignUpInput) => Promise<SignUpResult>
  signOut: () => Promise<void>
}
