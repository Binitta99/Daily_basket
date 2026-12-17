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

/**
 * Wrap login and signup. Signed-in users are sent to the right place for THEIR role:
 *  - admins -> /admin/...   - customers -> never an /admin page
 * The saved "from" page is only used when that role is allowed to open it, so a
 * customer who logs in right after an admin logged out is not sent to the admin page.
 */
export function GuestOnly() {
  const { user, isAdmin, loading, profileLoading } = useAuth()
  const location = useLocation()

  if (loading) return <FullScreenLoader />
  if (user) {
    // wait for the role, otherwise we could redirect before we know who this is
    if (profileLoading) return <FullScreenLoader />

    const from = (location.state as LocationState | null)?.from?.pathname
    const isAdminPath = from?.startsWith('/admin') ?? false
    const allowed = from && from !== '/login' && from !== '/signup' && isAdminPath === isAdmin

    return <Navigate to={allowed ? from : isAdmin ? '/admin/products' : '/'} replace />
  }
  return <Outlet />
}
