import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { db } from '../lib/db'
import { useAuth } from '../auth/useAuth'
import { useCart } from '../lib/useCart'
import { discardQueuedOrder, retryQueuedOrder } from '../lib/offlineQueue'
import { pendingPaymentMessage } from '../lib/Payments'
import { usePendingPayments } from '../lib/usePendingPayments'

interface Props {
  /** called when a payment that was being confirmed has become an order */
  onOrderAppeared?: () => void
}

export default function PendingOrders({ onOrderAppeared }: Props) {
  const { user } = useAuth()
  const uid = user?.id
  const { refresh } = useCart()
  // the server removes paid items from the cart, so reload it too
  const payments = usePendingPayments(() => {
    void refresh()
    onOrderAppeared?.()
  })
  // only this user's queued orders (older rows without an owner are still shown)
  const rows = useLiveQuery(
    () => db.queuedOrders.toArray().then((all) => all.filter((r) => !r.user_id || r.user_id === uid)),
    [uid],
    [],
  )
  if (rows.length === 0 && payments.length === 0) return null
  return (
    <section className="space-y-2">
      <h2 className="font-bold">Pending</h2>

      {payments.map((p) => (
        <div
          key={p.sessionId}
          role="status"
          className="flex items-start gap-3 rounded-xl border border-line bg-amber-50 p-3 text-sm"
        >
          {p.state === 'confirming' && (
            <span
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 animate-spin rounded-full border-2 border-leaf-100 border-t-leaf-600"
            />
          )}
          <div className="space-y-2">
            <p>{pendingPaymentMessage(p)}</p>
            {p.state === 'failed' && (
              <Link to="/cart" className="link font-semibold">Go to cart</Link>
            )}
          </div>
        </div>
      ))}

      {rows.map((r) => (
        <div key={r.id} className="rounded-xl border border-line bg-amber-50 p-3 text-sm">
          <p className="font-semibold">
            {r.payload.items.reduce((n, i) => n + i.qty, 0)} items · {new Date(r.created_at).toLocaleString()}
          </p>
          <p>{r.error ? `Could not send: ${r.error}` : 'Saved on this phone. Will be sent when you are online.'}</p>
          {r.error && (
            <div className="mt-2 flex gap-3">
              <button type="button" className="link" onClick={() => void retryQueuedOrder(r.id!)}>Retry</button>
              <button type="button" className="font-semibold text-tomato-700" onClick={() => void discardQueuedOrder(r.id!)}>Discard</button>
            </div>
          )}
        </div>
      ))}
    </section>
  )
}
