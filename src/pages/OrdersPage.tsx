import { useCallback, useEffect, useState ,useRef} from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import CancelRequestDialog from '../components/CancelRequestDialog'
import ConfirmDialog from '../components/ConfirmDialog'
import PaymentBadge from '../components/PaymentBadge'
import PendingOrders from '../components/PendingOrders'
import {
  loadCancelRequests,
  loadOrders,
  reorder,
  requestCancellation,
  SLOT_LABEL,
  STATUS_LABEL,
  STATUS_STEPS,
  type CancelRequest,
  type OrderRow,
  type ReorderResult,
} from '../lib/Orders'
import { syncQueuedOrders } from '../lib/offlineQueue'
import {
  cancelConfirmText,
  cancelledOrderNotice,
  cancelOrder,
  cancelPaidOrder,
  isPaidOnline,
  refundMessage
} from '../lib/Payments'
import { useCart } from '../lib/useCart'
import { useAuth } from '../auth/useAuth'
import { ORDERS_CACHE_PREFIX } from '../lib/clearUserData'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
/** Cancel area for a confirmed or packed order: ask, wait, or see the answer. */
function CancelRequestArea({
  order,
  request,
  onRequest
}: {
  order: OrderRow
  request?: CancelRequest
  onRequest: (order: OrderRow) => void
}) {
  if (order.status === 'out_for_delivery') {
    return (
      <p className="text-sm text-ink-soft">
        This order is on its way and can no longer be cancelled.
      </p>
    )
  }

  if (order.status !== 'confirmed' && order.status !== 'packed') return null

  if (request?.status === 'pending') {
    return (
      <div role="status" className="space-y-1 rounded-xl bg-amber-100 p-3 text-sm">
        <p className="font-bold text-amber-900">Cancellation requested</p>
        <p>Waiting for the shop to approve. Your order stays on schedule until then.</p>
        {request.reason && <p className="text-ink-soft">Your reason: {request.reason}</p>}
      </div>
    )
  }

  if (request?.status === 'rejected') {
    return (
      <div role="status" className="space-y-1 rounded-xl bg-red-100 p-3 text-sm">
        <p className="font-bold text-tomato-700">Cancellation request declined</p>
        {request.admin_note && <p>Shop note: {request.admin_note}</p>}
        <p>Your order will be delivered as planned.</p>
      </div>
    )
  }

  return (
    <button
      type="button"
      onClick={() => onRequest(order)}
      className="h-11 w-full rounded-xl border border-field font-semibold text-tomato-700"
    >
      Request cancellation
    </button>
  )
}

export default function OrdersPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const state = location.state as { placed?: boolean; queued?: boolean; orderNo?: number | null } | null

  const [orders, setOrders] = useState<OrderRow[]>([])
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState('')
  const [busyId, setBusyId] = useState('')
  const [reorderInfo, setReorderInfo] = useState<{
    orderNo: number | null
    result: ReorderResult
  } | null>(null)
  const [cancelTarget, setCancelTarget] = useState<OrderRow | null>(null)
  const [cancelling, setCancelling] = useState(false)
  const [cancelMsg, setCancelMsg] = useState('')
  const [requests, setRequests] = useState<Record<string, CancelRequest>>({})
  const [requestTarget, setRequestTarget] = useState<OrderRow | null>(null)
  const [requesting, setRequesting] = useState(false)
  const [requestError, setRequestError] = useState('')
  const { refresh: refreshCart } = useCart()
  const { user } = useAuth()
  // How many of this user's orders are still waiting to be sent
const pendingCount = useLiveQuery(
  () =>
    db.queuedOrders
      .toArray()
      .then((all) => all.filter((r) => !r.user_id || r.user_id === user?.id).length),
  [user?.id],
  0,
)
  const CACHE_KEY = `${ORDERS_CACHE_PREFIX}:${user?.id ?? 'none'}` // one cache per user

  const load = useCallback(async () => {
    try {
      const [list, asked] = await Promise.all([
        loadOrders(),
        loadCancelRequests().catch(() => null) // the orders still show if this fails
      ])
      setOrders(list)
      if (asked) setRequests(asked)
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
  }, [CACHE_KEY])
// When the last waiting order is sent, reload the list and tell the user
const prevPending = useRef(0)
useEffect(() => {
  if (prevPending.current > 0 && pendingCount === 0) {
    void load().then(() => setNotice('Your saved order was placed.'))
  }
  prevPending.current = pendingCount
}, [pendingCount, load])
  useEffect(() => {
    void load()
    // When the network returns: send queued orders first, then refresh the list
    const onOnline = () => {
      void syncQueuedOrders().then(() => load())
    }
    window.addEventListener('online', onOnline)
    return () => window.removeEventListener('online', onOnline)
  }, [load])

  // While a request waits for the shop, check for its answer every 20 seconds.
  const waitingForShop = Object.values(requests).some(r => r.status === 'pending')
  useEffect(() => {
    if (!waitingForShop) return
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine) void load()
    }, 20000)
    return () => window.clearInterval(id)
  }, [waitingForShop, load])

  async function onRequestCancel(reason: string) {
    const order = requestTarget
    if (!order || requesting) return
    setRequesting(true)
    setRequestError('')
    try {
      await requestCancellation(order.id, reason)
      setRequestTarget(null)
      await load()
      setCancelMsg('Cancellation requested. The shop will approve or decline it soon.')
    } catch (e) {
      setRequestError(
        navigator.onLine ? (e as Error).message : 'Requesting a cancellation needs an internet connection.'
      )
    } finally {
      setRequesting(false)
    }
  }

  async function onReorder(order: OrderRow) {
    setBusyId(order.id)
    setReorderInfo(null)
    setNotice('')
    try {
      const result = await reorder(order.id)
      await refreshCart() // so the cart page shows the new items

      if (result.added === 0) {
        setReorderInfo({ orderNo: order.order_no, result })
        return
      }
      // everything went in unchanged: go straight to the cart
      if (result.clean) {
        navigate('/cart')
        return
      }
      // something changed (stock, price, unavailable): show it first
      setReorderInfo({ orderNo: order.order_no, result })
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (e) {
      setNotice(navigator.onLine ? (e as Error).message : 'Reorder needs an internet connection.')
    } finally {
      setBusyId('')
    }
  }

  // One handler for every cancel: paid online orders go through the refund function
  async function onCancel() {
    const order = cancelTarget
    if (!order || cancelling) return
    setCancelling(true)
    setCancelMsg('')
    setNotice('')
    try {
      let message = 'Order cancelled.'
      if (isPaidOnline(order)) {
        const { refund } = await cancelPaidOrder({
          order_id: order.id,
          reason: 'Cancelled by customer'
        })
        message = refundMessage(refund.started ? 'started' : 'queued', refund.amount_paise)
      } else {
        await cancelOrder(order.id, 'Cancelled by customer')
      }
      setCancelTarget(null)
      await load()
      setCancelMsg(message)
    } catch (e) {
      setCancelTarget(null)
      setNotice(navigator.onLine ? (e as Error).message : 'Cancelling needs an internet connection.')
    } finally {
      setCancelling(false)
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
    
      {cancelMsg && (
        <p role="status" className="rounded-xl bg-leaf-100 p-3">{cancelMsg}</p>
      )}
      {notice && <p role="status" className="text-sm text-ink-soft">{notice}</p>}

      {reorderInfo && (
        <section
          role="status"
          className="space-y-2 rounded-2xl border border-line bg-amber-50 p-4 text-sm"
        >
          <p className="font-bold">
            {reorderInfo.result.added > 0
              ? `Reorder of #${reorderInfo.orderNo ?? ''}: ${reorderInfo.result.added} item(s) added to your cart`
              : `Reorder of #${reorderInfo.orderNo ?? ''}: nothing could be added`}
          </p>
          <ul className="space-y-1">
            {reorderInfo.result.lines.map((l, idx) => (
              <li key={l.product_id ?? idx}>
                <span className="font-semibold">{l.name}</span>
                {l.status === 'added' && ` – added ${l.added}`}
                {l.status === 'reduced' &&
                  ` – only ${l.cartQty} in your cart (wanted ${l.requested}; limited by stock or max per order)`}
                {l.status === 'out_of_stock' && ' – out of stock right now'}
                {l.status === 'unavailable' && ' – no longer available'}
                {l.priceChanged && l.newPrice !== null && (
                  <span className="text-tomato-700">
                    {' '}· price changed ₹{l.oldPrice} → ₹{l.newPrice}
                  </span>
                )}
              </li>
            ))}
          </ul>
          <div className="flex gap-4 pt-1">
            {reorderInfo.result.added > 0 && (
              <Link to="/cart" className="link font-semibold">
                Go to cart
              </Link>
            )}
            <button type="button" className="link" onClick={() => setReorderInfo(null)}>
              Dismiss
            </button>
          </div>
        </section>
      )}

      <PendingOrders onOrderAppeared={() => void load()} />

      {loading && <p>Loading…</p>}
      {!loading && orders.length === 0 && <p>No orders yet.</p>}

      <ul className="space-y-3">
        {orders.map((o) => {
          const cancelled = o.status === 'cancelled'
          // "confirmed" sits between placed and packed on the progress bar
          const step = STATUS_STEPS.indexOf(o.status === 'confirmed' ? 'placed' : o.status)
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

              <p className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">Status: {STATUS_LABEL[o.status]}</span>
                <PaymentBadge method={o.payment_method} status={o.payment_status} />
              </p>
              {cancelled && (
                <p role="status" className="rounded-xl bg-red-100 p-3 text-sm font-semibold text-tomato-700">
                  {cancelledOrderNotice(o)}
                </p>
              )}
              {!cancelled && (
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
              )}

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

              {o.status === 'placed' && (
                <button
                  type="button"
                  onClick={() => setCancelTarget(o)}
                  className="h-11 w-full rounded-xl border border-field font-semibold text-tomato-700"
                >
                  Cancel order
                </button>
              )}

              <CancelRequestArea
                order={o}
                request={requests[o.id]}
                onRequest={target => {
                  setRequestError('')
                  setRequestTarget(target)
                }}
              />
            </li>
          )
        })}
      </ul>

      <CancelRequestDialog
        key={requestTarget?.id ?? 'none'}
        open={requestTarget !== null}
        orderLabel={requestTarget?.order_no ? `#${requestTarget.order_no}` : ''}
        busy={requesting}
        error={requestError}
        onSubmit={reason => void onRequestCancel(reason)}
        onClose={() => setRequestTarget(null)}
      />

      <ConfirmDialog
        open={cancelTarget !== null}
        title={`Cancel order${cancelTarget?.order_no ? ` #${cancelTarget.order_no}` : ''}?`}
        message={
          cancelTarget
            ? cancelConfirmText(isPaidOnline(cancelTarget), Number(cancelTarget.total))
            : ''
        }
        confirmLabel="Cancel order"
        danger
        busy={cancelling}
        onConfirm={() => void onCancel()}
        onCancel={() => setCancelTarget(null)}
      />
    </main>
  )
}