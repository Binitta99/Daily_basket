// Supabase clients. The user client carries the caller's JWT (RLS applies);
// the service client bypasses RLS and must only be given verified identities.
import { createClient, type SupabaseClient, type User } from 'npm:@supabase/supabase-js@2.45.4'
import { env } from './env.ts'
import { HttpError } from './http.ts'

const opts = { auth: { persistSession: false, autoRefreshToken: false } }

export function userClient(req: Request): SupabaseClient {
  return createClient(env.supabaseUrl, env.supabaseAnonKey, {
    ...opts,
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  })
}

export function serviceClient(): SupabaseClient {
  return createClient(env.supabaseUrl, env.serviceRoleKey, opts)
}

export interface AuthedUser {
  user: User
  client: SupabaseClient
}

export async function requireUser(req: Request): Promise<AuthedUser> {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!token) throw new HttpError(401, 'Please sign in again.')
  const client = userClient(req)
  const { data, error } = await client.auth.getUser(token)
  if (error || !data.user) throw new HttpError(401, 'Please sign in again.')
  return { user: data.user, client }
}

export async function requireAdmin(req: Request): Promise<AuthedUser> {
  const authed = await requireUser(req)
  const { data, error } = await authed.client.rpc('is_admin')
  if (error) {
    console.error('is_admin failed:', error.message)
    throw new HttpError(500, 'Something went wrong. Please try again.')
  }
  if (data !== true) throw new HttpError(403, 'Admins only.')
  return authed
}
