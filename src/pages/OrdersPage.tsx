import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import PendingOrders from '../components/PendingOrders'
import {
  loadOrders,
  reorder,
  SLOT_LABEL,
  STATUS_LABEL,
  STATUS_STEPS,
  type OrderRow,
} from '../lib/Orders'
import { syncQueuedOrders } from '../lib/offlineQueue'

const CACHE_KEY = 'orders-cache'

export default function OrdersPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const state = location.state as { placed?: boolean; queued?: boolean; orderNo?: number | null } | null

  const [orders, setOrders] = useState<OrderRow[]>([])
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState('')
  const [busyId, setBusyId] = useState('')

  const load = useCallback(async () => {
    try {
      const list = await loadOrders()
      setOrders(list)
      setNotice('')
      localStorage.setItem(CACHE_KEY, JSON.stringify(list))
    } catch {
      try {
        const saved = localStorage.getItem(CACHE_KEY)
        if (saved) setOrders(JSON.parse(saved) as OrderRow[])
      } catch {
        /* ignore a broken cache */
      }
      setNotice(
        navigator.onLine
          ? 'Could not load orders. Please try again.'
          : "You're offline. Showing saved orders.",
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
    // When the network returns: send queued orders first, then refresh the list
    const onOnline = () => {
      void syncQueuedOrders().then(() => load())
    }
    window.addEventListener('online', onOnline)
    return () => window.removeEventListener('online', onOnline)
  }, [load])

  async function onReorder(order: OrderRow) {
    setBusyId(order.id)
    try {
      const { added, skipped } = await reorder(order)
      if (skipped.length > 0) {
        setNotice(`Added ${added}. Not available: ${skipped.join(', ')}.`)
      }
      if (added > 0) navigate('/cart')
    } catch (e) {
      setNotice(navigator.onLine ? (e as Error).message : 'Reorder needs an internet connection.')
    } finally {
      setBusyId('')
    }
  }

  return (
    <main className="mx-auto max-w-xl space-y-4 p-4">
      <Link to="/products" className="link inline-flex min-h-11 items-center">
        ← Products
      </Link>
      <h1 className="text-2xl font-bold">Your orders</h1>

      {state?.placed && (
        <p role="status" className="rounded-xl bg-leaf-100 p-3">
          Order placed{state.orderNo ? ` (#${state.orderNo})` : ''}. Thank you!
        </p>
      )}
      {state?.queued && (
        <p role="status" className="rounded-xl bg-amber-100 p-3">
          Saved on this phone. It will be sent when you are back online.
        </p>
      )}
      {notice && <p role="status" className="text-sm text-ink-soft">{notice}</p>}

      <PendingOrders />

      {loading && <p>Loading…</p>}
      {!loading && orders.length === 0 && <p>No orders yet.</p>}

      <ul className="space-y-3">
        {orders.map((o) => {
          const step = STATUS_STEPS.indexOf(o.status)
          return (
            <li key={o.id} className="space-y-2 rounded-2xl border border-line bg-white p-4">
              <div className="flex justify-between">
                <p className="font-bold">Order {o.order_no ? `#${o.order_no}` : ''}</p>
                <p className="font-bold">₹{o.total}</p>
              </div>
              <p className="text-sm text-ink-soft">
                {new Date(o.created_at).toLocaleString()}
                {o.delivery_date ? ` · Delivery ${o.delivery_date}` : ''}
                {o.delivery_slot ? ` · ${SLOT_LABEL[o.delivery_slot]}` : ''}
              </p>

              <p className="font-semibold">Status: {STATUS_LABEL[o.status]}</p>
              <ol className="flex gap-1 text-xs" aria-label="Order progress">
                {STATUS_STEPS.map((s, i) => (
                  <li
                    key={s}
                    className={`flex-1 rounded-lg px-1 py-1 text-center ${
                      i <= step ? 'bg-leaf-700 text-white' : 'bg-leaf-100 text-ink-soft'
                    }`}
                  >
                    {STATUS_LABEL[s]}
                  </li>
                ))}
              </ol>

              <ul className="text-sm">
                {o.order_items.map((i) => (
                  <li key={i.id} className="flex justify-between">
                    <span>{i.product_name} × {i.qty}</span>
                    <span>₹{i.price * i.qty}</span>
                  </li>
                ))}
              </ul>

              <button
                type="button"
                disabled={busyId === o.id}
                onClick={() => void onReorder(o)}
                className="btn-primary"
              >
                {busyId === o.id ? 'Adding…' : 'Reorder'}
              </button>
            </li>
          )
        })}
      </ul>
    </main>
  )
}