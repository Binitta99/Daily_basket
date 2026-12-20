import { cn } from '../lib/cn'
import type { NewOrderAlert } from '../lib/useAdminOrderAlerts'

interface ToastsProps {
  alerts: NewOrderAlert[]
  onView: () => void
  onDismiss: (id: string) => void
}

/** Banners for new orders. They stay until the admin dismisses them. */
export default function OrderAlertToasts({ alerts, onView, onDismiss }: ToastsProps) {
  return (
    <div
      role="region"
      aria-label="Order alerts"
      aria-live="assertive"
      className="pointer-events-none fixed right-3 top-3 z-50 flex w-[min(22rem,calc(100vw-1.5rem))] flex-col gap-2"
    >
      {alerts.map(a => (
        <div
          key={a.id}
          className={cn(
            'pointer-events-auto rounded-xl border border-line border-l-4 bg-white p-3 shadow-lg',
            a.kind === 'cancel' ? 'border-l-tomato-600' : 'border-l-yolk-400'
          )}
        >
          <p className="font-bold">
            {a.kind === 'cancel'
              ? `Cancellation request${a.orderNo ? ` #${a.orderNo}` : ''}`
              : a.orderNo ? `New order #${a.orderNo}` : 'New order'}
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
      ))}
    </div>
  )
}
