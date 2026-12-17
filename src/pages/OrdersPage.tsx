import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { loadOrders, reorder, SLOT_LABEL, STATUS_LABEL, STATUS_STEPS, type OrderRow } from '../lib/Orders'
import { PAYMENT_LABEL } from '../lib/Payments'
import { supabase } from '../lib/supabase'

export default function OrdersPage() {
  const [orders, setOrders] = useState<OrderRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const navigate = useNavigate()
  const placed = (useLocation().state as { placed?: boolean; orderNo?: number | null } | null) ?? null

  const load = useCallback(async () => {
    try {
      setOrders(await loadOrders())
      setError('')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
    // Reload when an order's status changes, so the customer sees it live
    const channel = supabase
      .channel('my-orders')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => void load())
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [load])

  async function handleReorder(order: OrderRow) {
    setNotice('')
    try {
      const { added, skipped } = await reorder(order)
      if (skipped.length) setNotice(`Not added (unavailable): ${skipped.join(', ')}`)
      if (added > 0 && skipped.length === 0) navigate('/cart')
    } catch (e) {
      setNotice((e as Error).message)
    }
  }

  return (
    <main className="mx-auto max-w-xl space-y-4 p-4">
      <h1 className="text-2xl font-bold">My orders</h1>
      {placed?.placed && (
        <p role="status" className="rounded-xl bg-leaf-100 p-3 font-semibold text-leaf-700">
          Order placed{placed.orderNo ? ` (#${placed.orderNo})` : ''}. Thank you!
        </p>
      )}
      {error && <p role="alert" className="text-tomato-700">{error}</p>}
      {notice && (
        <p role="status" className="rounded-xl bg-amber-100 p-3 text-amber-900">
          {notice} <Link to="/cart" className="link">View cart</Link>
        </p>
      )}
      {loading && <p>Loading…</p>}
      {!loading && !error && orders.length === 0 && (
        <p>No orders yet. <Link to="/products" className="link">Start shopping</Link></p>
      )}

      <ul className="space-y-3">
        {orders.map((o) => {
          const step = STATUS_STEPS.indexOf(o.status)
          return (
            <li key={o.id} className="space-y-3 rounded-2xl border border-line bg-white p-4">
              <div className="flex items-center justify-between">
                <p className="font-bold">Order #{o.order_no ?? o.id.slice(0, 8)}</p>
                <p className="text-sm text-ink-soft">{new Date(o.created_at).toLocaleDateString()}</p>
              </div>

              <ol className="grid grid-cols-4 gap-1 text-center text-xs" aria-label={`Status: ${STATUS_LABEL[o.status]}`}>
                {STATUS_STEPS.map((s, i) => (
                  <li key={s} className={i <= step ? 'font-semibold text-leaf-700' : 'text-ink-soft'}>
                    <div className={`mx-auto mb-1 h-1.5 rounded-full ${i <= step ? 'bg-leaf-600' : 'bg-line'}`} />
                    {STATUS_LABEL[s]}
                  </li>
                ))}
              </ol>

              <ul className="space-y-1 text-sm">
                {o.order_items.map((i) => (
                  <li key={i.id} className="flex justify-between">
                    <span>{i.product_name} × {i.qty}</span>
                    <span>₹{i.price * i.qty}</span>
                  </li>
                ))}
              </ul>
              <p className="flex justify-between font-bold"><span>Total</span><span>₹{o.total}</span></p>

              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>{o.payment_method === 'cod' ? 'Cash on Delivery' : 'Razorpay'}</span>
                <span className="rounded-full border border-line px-3 py-1 font-semibold">
                  Payment: {PAYMENT_LABEL[o.payment_status] ?? o.payment_status}
                </span>
              </div>

              <p className="text-sm text-ink-soft">
                {o.delivery_date ? `${o.delivery_date} · ` : ''}{SLOT_LABEL[o.delivery_slot]} · {o.address}
              </p>
              <button type="button" onClick={() => void handleReorder(o)} className="btn-primary">Reorder</button>
            </li>
          )
        })}
      </ul>
    </main>
  )
}