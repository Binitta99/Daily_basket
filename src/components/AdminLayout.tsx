import { NavLink, Outlet } from 'react-router-dom'
import { cn } from '../lib/cn'
import AppHeader from './AppHeader'

const ADMIN_LINKS = [
  { to: '/admin/products', label: 'Products' },
  { to: '/admin/orders', label: 'Orders' },
]

/** Layout for admin pages: same header as customers, with admin links and no cart. */
export default function AdminLayout() {
  return (
    <div className="min-h-svh bg-leaf-50">
      <AppHeader
        nav={
          <nav aria-label="Admin" className="flex items-center gap-3">
            {ADMIN_LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                className={({ isActive }) =>
                  cn('link inline-flex h-11 items-center', isActive && 'underline')
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>
        }
      />
      <Outlet />
    </div>
  )
}
