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
      aria-label="New orders"
      aria-live="assertive"
      className="pointer-events-none fixed right-3 top-3 z-50 flex w-[min(22rem,calc(100vw-1.5rem))] flex-col gap-2"
    >
      {alerts.map(a => (
        <div
          key={a.id}
          className="pointer-events-auto rounded-xl border border-line border-l-4 border-l-yolk-400 bg-white p-3 shadow-lg"
        >
          <p className="font-bold">
            {a.orderNo ? `New order #${a.orderNo}` : 'New order'}
          </p>
          <p className="text-sm text-ink-soft">{a.customer} just placed an order.</p>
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

interface ToggleProps {
  soundOn: boolean
  soundReady: boolean
  onChange: (on: boolean) => void
}

/** "Order sound: On/Off". When on but the browser still blocks sound, one tap fixes it. */
export function OrderSoundToggle({ soundOn, soundReady, onChange }: ToggleProps) {
  const blocked = soundOn && !soundReady

  return (
    <button
      type="button"
      role="switch"
      aria-checked={soundOn}
      onClick={() => onChange(blocked ? true : !soundOn)}
      className="inline-flex h-11 items-center gap-2 text-sm font-semibold"
    >
      {blocked ? 'Order sound: tap to enable' : `Order sound: ${soundOn ? 'On' : 'Off'}`}
      <span
        aria-hidden="true"
        className={cn(
          'relative h-5 w-9 rounded-full transition-colors',
          soundOn && !blocked ? 'bg-leaf-600' : blocked ? 'bg-yolk-400' : 'bg-field'
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 size-4 rounded-full bg-white transition-all',
            soundOn ? 'left-[1.1rem]' : 'left-0.5'
          )}
        />
      </span>
    </button>
  )
}
