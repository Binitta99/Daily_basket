import type { LowStockAlert } from '../lib/useLowStockAlerts'

interface Props {
  alerts: LowStockAlert[]
  onView: () => void
  onDismiss: (id: string) => void
}

/** Amber banners for products that are running low. They stay until dismissed. */
export default function LowStockToasts({ alerts, onView, onDismiss }: Props) {
  return (
    <div
      role="region"
      aria-label="Low stock alerts"
      aria-live="assertive"
      className="pointer-events-none fixed bottom-3 right-3 z-50 flex w-[min(22rem,calc(100vw-1.5rem))] flex-col gap-2"
    >
      {alerts.map(a => (
        <div
          key={a.id}
          className="pointer-events-auto rounded-xl border border-line border-l-4 border-l-amber-500 bg-white p-3 shadow-lg"
        >
          <p className="font-bold">Low stock: {a.productName}</p>
          <p className="text-sm text-ink-soft">
            {a.stock === 0 ? 'Out of stock now.' : `Only ${a.stock} left.`}
          </p>
          <div className="mt-2 flex items-center gap-4">
            <button
              type="button"
              onClick={onView}
              className="link inline-flex h-11 items-center font-semibold"
            >
              View products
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
