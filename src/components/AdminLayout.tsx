import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { cn } from '../lib/cn'
import { disableOrderAlerts, enableOrderAlerts, getAlertState } from '../lib/push'
import { useAdminOrderAlerts } from '../lib/useAdminOrderAlerts'
import { useRefundQueue } from '../lib/useRefundQueue'
import type { AlertState } from '../types/payments'
import AppHeader from './AppHeader'
import OrderAlertToasts, { OrderSoundToggle } from './OrderAlertToasts'

const ADMIN_LINKS = [
  { to: '/admin', label: 'Dashboard', end: true },
  { to: '/admin/products', label: 'Products', end: false },
  { to: '/admin/orders', label: 'Orders', end: false },
  { to: '/admin/refunds', label: 'Refunds', end: false }
]

// "Order alerts: On/Off". Hidden when push is unavailable. Permission is only
// asked when the admin taps it, never on page load.
function OrderAlertsToggle() {
  const [state, setState] = useState<AlertState>('unsupported')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    void getAlertState().then(s => {
      if (alive) setState(s)
    })
    return () => {
      alive = false
    }
  }, [])

  if (state === 'unsupported') return null

  async function toggle() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      setState(state === 'on' ? await disableOrderAlerts() : await enableOrderAlerts())
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (state === 'denied') {
    return (
      <span className="text-sm text-ink-soft">
        Order alerts: Blocked (allow notifications in browser settings)
      </span>
    )
  }

  return (
    <div className="flex items-center gap-2">
      {error && <span role="alert" className="text-xs text-tomato-700">{error}</span>}
      <button
        type="button"
        role="switch"
        aria-checked={state === 'on'}
        disabled={busy}
        onClick={() => void toggle()}
        className="inline-flex h-11 items-center gap-2 text-sm font-semibold disabled:opacity-60"
      >
        Order alerts: {state === 'on' ? 'On' : 'Off'}
        <span
          aria-hidden="true"
          className={cn(
            'relative h-5 w-9 rounded-full transition-colors',
            state === 'on' ? 'bg-leaf-600' : 'bg-field'
          )}
        >
          <span
            className={cn(
              'absolute top-0.5 size-4 rounded-full bg-white transition-all',
              state === 'on' ? 'left-[1.1rem]' : 'left-0.5'
            )}
          />
        </span>
      </button>
    </div>
  )
}

/** Layout for admin pages: same header as customers, with admin links and no cart. */
export default function AdminLayout() {
  const queue = useRefundQueue()
  const alerts = useAdminOrderAlerts()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  // bumping the key reloads the page content (used when already on Orders)
  const [reloadKey, setReloadKey] = useState(0)

  function viewOrders() {
    alerts.dismissAll()
    if (pathname === '/admin/orders') setReloadKey(k => k + 1)
    else navigate('/admin/orders')
  }

  return (
    <div className="min-h-svh bg-leaf-50">
      <AppHeader />
      <div className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-4 px-4">
          <nav aria-label="Admin" className="flex items-center gap-4 overflow-x-auto">
            {ADMIN_LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
                className={({ isActive }) =>
                  cn('link inline-flex h-11 shrink-0 items-center gap-1.5', isActive && 'underline')
                }
              >
                {link.label}
                {link.to === '/admin/refunds' && queue.count > 0 && (
                  <span
                    aria-label={`${queue.count} pending`}
                    className="min-w-5 rounded-full bg-tomato-600 px-1.5 text-center text-xs font-bold leading-5 text-white"
                  >
                    {queue.count}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>
          <div className="flex flex-wrap items-center gap-x-4">
            <OrderSoundToggle
              soundOn={alerts.soundOn}
              soundReady={alerts.soundReady}
              onChange={on => void alerts.setSoundOn(on)}
            />
            <OrderAlertsToggle />
          </div>
        </div>
      </div>
      <OrderAlertToasts
        alerts={alerts.alerts}
        onView={viewOrders}
        onDismiss={alerts.dismiss}
      />
      <Outlet key={reloadKey} context={queue} />
    </div>
  )
}
