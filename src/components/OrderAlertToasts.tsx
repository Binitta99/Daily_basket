import { useEffect, useState } from 'react'
import { cn } from '../lib/cn'
import type { NewOrderAlert } from '../lib/useAdminOrderAlerts'

const AUTO_DISMISS_MS = 8000

interface ToastsProps {
  alerts: NewOrderAlert[]
  onView: () => void
  onDismiss: (id: string) => void
}

interface ToastProps {
  alert: NewOrderAlert
  onView: () => void
  onDismiss: (id: string) => void
}

/**
 * One banner that closes itself. The countdown waits while the tab is hidden
 * (so an away admin does not miss it) and while the banner is hovered or focused.
 */
function OrderToast({ alert: a, onView, onDismiss }: ToastProps) {
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const [visible, setVisible] = useState(() => document.visibilityState === 'visible')
  const paused = hovered || focused || !visible

  useEffect(() => {
    const update = () => setVisible(document.visibilityState === 'visible')
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [])

  useEffect(() => {
    if (paused) return
    const timer = window.setTimeout(() => onDismiss(a.id), AUTO_DISMISS_MS)
    return () => window.clearTimeout(timer)
  }, [paused, a.id, onDismiss])

  return (
    <div
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={e => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false)
      }}
      className={cn(
        'pointer-events-auto rounded-xl border border-line border-l-4 bg-white p-3 shadow-lg',
        a.kind === 'cancel' ? 'border-l-tomato-600' : 'border-l-yolk-400'
      )}
    >
      <p className="font-bold">
        {a.kind === 'cancel'
          ? `Cancellation request${a.orderNo ? ` #${a.orderNo}` : ''}`
          : 'New order'}
      </p>

      <p className="text-sm text-ink-soft">
        {a.kind === 'cancel'
          ? `${a.customer} wants to cancel a confirmed order.`
          : `${a.customer} just placed an order.`}
      </p>

      <div className="mt-2 flex items-center gap-4">
        <button
          type="button"
          onClick={onView}
          className="link inline-flex h-11 items-center font-semibold"
        >
          View orders
        </button>

        <button
          type="button"
          onClick={() => onDismiss(a.id)}
          className="inline-flex h-11 items-center text-sm font-semibold text-ink-soft"
        >
          Dismiss
        </button>
      </div>
    </div>
  )
}

/** Banners for new orders. They close by themselves after a few seconds. */
export default function OrderAlertToasts({ alerts, onView, onDismiss }: ToastsProps) {
  return (
    <div
      role="region"
      aria-label="Order alerts"
      aria-live="assertive"
      className="pointer-events-none fixed right-3 top-3 z-50 flex w-[min(22rem,calc(100vw-1.5rem))] flex-col gap-2"
    >
      {alerts.map(a => (
        <OrderToast key={a.id} alert={a} onView={onView} onDismiss={onDismiss} />
      ))}
    </div>
  )
}
