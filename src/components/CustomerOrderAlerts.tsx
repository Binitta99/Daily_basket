
import { useEffect, useState } from 'react'
import { cn } from '../lib/cn'
import {
  disableOrderAlerts,
  enableOrderAlerts,
  getAlertState
} from '../lib/push'
import type { AlertState } from '../types/payments'

export default function CustomerOrderAlerts() {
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

  async function toggleNotifications() {
    if (busy) return

    setBusy(true)
    setError('')

    try {
      const next =
        state === 'on'
          ? await disableOrderAlerts()
          : await enableOrderAlerts()

      setState(next)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-1">
      <p className="px-2 pb-1 text-xs font-bold uppercase tracking-wide text-ink-soft">
        Order Alerts
      </p>

      {state === 'unsupported' ? (
        <p className="px-2 py-2 text-xs text-ink-soft">
          Browser notifications are not supported.
        </p>
      ) : state === 'denied' ? (
        <p className="px-2 py-2 text-xs text-ink-soft">
          Notifications are blocked. Allow them in your browser settings.
        </p>
      ) : (
        <button
          type="button"
          role="switch"
          aria-checked={state === 'on'}
          disabled={busy}
          onClick={() => void toggleNotifications()}
          className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl px-2 py-1.5 text-left hover:bg-leaf-50 disabled:opacity-60"
        >
          <span>
            <span className="block text-sm font-semibold">
              Notifications
            </span>
            <span className="block text-xs text-ink-soft">
              Get updates when your order status changes
            </span>
          </span>

          <span
            className={cn(
              'relative h-6 w-11 shrink-0 rounded-full transition-colors',
              state === 'on' ? 'bg-leaf-600' : 'bg-field'
            )}
          >
            <span
              className={cn(
                'absolute top-0.5 size-5 rounded-full bg-white shadow transition-all',
                state === 'on' ? 'left-[1.375rem]' : 'left-0.5'
              )}
            />
          </span>
        </button>
      )}

      {error && (
        <p role="alert" className="px-2 text-xs text-tomato-700">
          {error}
        </p>
      )}
    </div>
  )
}
