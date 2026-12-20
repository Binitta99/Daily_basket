import { useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { cn } from '../lib/cn'
import { useAdminOrderAlerts } from '../lib/useAdminOrderAlerts'
import { useLowStockAlerts } from '../lib/useLowStockAlerts'
import { useRefundQueue } from '../lib/useRefundQueue'
import AppHeader from './AppHeader'
import AlertSettings from './admin/AlertSettings'
import OrderAlertToasts from './OrderAlertToasts'
import LowStockToasts from './LowStockToasts'

const ADMIN_LINKS = [
  { to: '/admin', label: 'Dashboard', end: true },
  { to: '/admin/products', label: 'Products', end: false },
  { to: '/admin/orders', label: 'Orders', end: false },
  { to: '/admin/refunds', label: 'Refunds', end: false }
]

/**
 * Layout for admin pages: same header as customers, with admin links and no cart.
 * The alert switches (sound, notifications) live in the profile card, top right.
 */
export default function AdminLayout() {
  const queue = useRefundQueue()
  const alerts = useAdminOrderAlerts()
  const lowStock = useLowStockAlerts()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  // bumping the key reloads the page content (used when already on Orders)
  const [reloadKey, setReloadKey] = useState(0)

  function viewOrders() {
    alerts.dismissAll()
    if (pathname === '/admin/orders') setReloadKey(k => k + 1)
    else navigate('/admin/orders')
  }

    function viewProducts() {
    lowStock.dismissAll()
    // already on Products: reload it so the new stock numbers show
    if (pathname === '/admin/products') setReloadKey(k => k + 1)
    else navigate('/admin/products')
  }

  return (
    <div className="min-h-svh bg-leaf-50">
      <AppHeader
       showNotifications={false}
        profileExtra={
          <AlertSettings
            soundOn={alerts.soundOn}
            soundReady={alerts.soundReady}
            onSoundChange={on => void alerts.setSoundOn(on)}
          />
        }
      />
      <div className="border-b border-line bg-white">
        <div className="mx-auto max-w-5xl px-4">
          <nav aria-label="Admin" className="flex items-center gap-4 overflow-x-auto sm:gap-6">
            {ADMIN_LINKS.map((link) => {
              const badge =
                link.to === '/admin/refunds'
                  ? queue.count
                  : link.to === '/admin/orders'
                    ? alerts.cancelPending
                    : link.to === '/admin/products'
                      ? lowStock.alerts.length
                      : 0

              return (
                <NavLink
                  key={link.to}
                  to={link.to}
                  end={link.end}
                  className={({ isActive }) =>
                    cn('link inline-flex h-11 shrink-0 items-center gap-1.5', isActive && 'underline')
                  }
                >
                  {link.label}
                  {badge > 0 && (
                    <span
                      aria-label={
                        link.to === '/admin/orders'
                          ? `${badge} cancellation ${badge === 1 ? 'request' : 'requests'}`
                          : link.to === '/admin/products'
                            ? `${badge} low stock ${badge === 1 ? 'alert' : 'alerts'}`
                            : `${badge} pending`
                      }
                      className="min-w-5 rounded-full bg-tomato-600 px-1.5 text-center text-xs font-bold leading-5 text-white"
                    >
                      {badge}
                    </span>
                  )}
                </NavLink>
              )
            })}
          </nav>
        </div>
      </div>
      <OrderAlertToasts
        alerts={alerts.alerts}
        onView={viewOrders}
        onDismiss={alerts.dismiss}
      />
      <LowStockToasts
        alerts={lowStock.alerts}
        onView={viewProducts}
        onDismiss={lowStock.dismiss}
      />
      <Outlet key={reloadKey} context={queue} />
    </div>
  )
}
