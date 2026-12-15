import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { FullScreenLoader } from '../components/FullScreenLoader'
import { useAuth } from './useAuth'
import type { Role } from './types'

interface LocationState {
  from?: { pathname: string }
}

/**
 * Wrap pages that need a signed-in user.
 * Pass role="admin" for admin-only pages (the real protection is still RLS in the database).
 */
export function RequireAuth({ role }: { role?: Role }) {
  const { user, profile, loading, profileLoading } = useAuth()
  const location = useLocation()

  if (loading) return <FullScreenLoader />
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />
  if (role) {
    if (profileLoading) return <FullScreenLoader />
    if (profile?.role !== role) return <Navigate to="/" replace />
  }
  return <Outlet />
}

/** Wrap login and signup. Signed-in users are sent back to where they came from, or home. */
export function GuestOnly() {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) return <FullScreenLoader />
  if (user) {
    const from = (location.state as LocationState | null)?.from?.pathname ?? '/'
    return <Navigate to={from} replace />
  }
  return <Outlet />
}
