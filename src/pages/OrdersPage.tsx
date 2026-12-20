import { useCallback, useEffect, useState ,useRef} from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import CancelRequestDialog from '../components/CancelRequestDialog'
import ConfirmDialog from '../components/ConfirmDialog'
import PaymentBadge from '../components/PaymentBadge'
import PendingOrders from '../components/PendingOrders'
import {
  loadCancelRequests,
  loadOrders,
  planReorder,
  requestCancellation,
  SLOT_LABEL,
  STATUS_LABEL,
  STATUS_STEPS,
  type CancelRequest,
  type OrderRow,
} from '../lib/Orders'
import type { CheckoutState, OrderStatus } from '../types'
import { syncQueuedOrders } from '../lib/offlineQueue'
import {
  cancelConfirmText,
  cancelledOrderNotice,
  cancelOrder,
  cancelPaidOrder,
  isPaidOnline,
  refundMessage
} from '../lib/Payments'
import { useAuth } from '../auth/useAuth'
import { ORDERS_CACHE_PREFIX } from '../lib/clearUserData'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { supabase } from '../lib/supabase'
/** Clears a message (text or true) `ms` after it appears. */
function useAutoClear<T extends string | boolean>(value: T, clear: (v: T) => void, ms: number) {
  useEffect(() => {
    if (!value) return
    const id = window.setTimeout(() => clear((typeof value === 'boolean' ? false : '') as T), ms)
    return () => window.clearTimeout(id)
  }, [value, clear, ms])
}

const ACTIVE: OrderStatus[] = ['placed', 'confirmed', 'packed', 'out_for_delivery']

const STATUS_STYLE: Record<OrderStatus, string> = {
  placed: 'bg-amber-100 text-amber-900',
  confirmed: 'bg-amber-100 text-amber-900',
  packed: 'bg-sky-100 text-sky-900',
  out_for_delivery: 'bg-indigo-100 text-indigo-900',
  delivered: 'bg-leaf-100 text-leaf-700',
  cancelled: 'bg-red-100 text-tomato-700',
}

/** "Milk" or "Milk + 2 more": the order is named by what is in it, not by a number. */
function orderTitle(o: OrderRow) {
  const [first, ...rest] = o.order_items
  if (!first) return 'Your order'
  return rest.length ? `${first.product_name} + ${rest.length} more` : first.product_name
}

function formatPlaced(iso: string) {
  return new Date(iso).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

function formatDelivery(date: string | null) {
  if (!date) return ''
  return new Date(`${date}T12:00:00`).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
}

const iconProps = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
}

const CheckIcon = () => (
  <svg {...iconProps} strokeWidth={3.5} className="size-3.5">
    <path d="m5 12 5 5 9-10" />
  </svg>
)
const TruckIcon = () => (
  <svg {...iconProps} className="size-4 text-leaf-700">
    <path d="M3 6h11v10H3zM14 10h4l3 3v3h-7" />
    <circle cx="7.5" cy="17.5" r="1.8" />
    <circle cx="17.5" cy="17.5" r="1.8" />
  </svg>
)
const RepeatIcon = () => (
  <svg {...iconProps} className="size-4">
    <path d="m17 2 4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3" />
  </svg>
)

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
  const [showPlaced, setShowPlaced] = useState(Boolean(state?.placed))
  const [busyId, setBusyId] = useState('')
  const [cancelTarget, setCancelTarget] = useState<OrderRow | null>(null)
  const [cancelling, setCancelling] = useState(false)
  const [cancelMsg, setCancelMsg] = useState('')
  const [requests, setRequests] = useState<Record<string, CancelRequest>>({})
  const [requestTarget, setRequestTarget] = useState<OrderRow | null>(null)
  const [requesting, setRequesting] = useState(false)
  const [requestError, setRequestError] = useState('')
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

  // `silent` = a background refresh: it never touches the message on screen
  const load = useCallback(async (silent = false): Promise<OrderRow[] | null> => {
    try {
      const [list, asked] = await Promise.all([
        loadOrders(),
        loadCancelRequests().catch(() => null) // the orders still show if this fails
      ])
      setOrders(list)
      if (asked) setRequests(asked)
      if (!silent) setNotice('')
      localStorage.setItem(CACHE_KEY, JSON.stringify(list))
      return list
    } catch {
      try {
        const saved = localStorage.getItem(CACHE_KEY)
        if (saved) setOrders(JSON.parse(saved) as OrderRow[])
      } catch {
        /* ignore a broken cache */
      }
      if (!silent) {
        setNotice(
          navigator.onLine
            ? 'Could not load orders. Please try again.'
            : "You're offline. Showing saved orders.",
        )
      }
      return null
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

  // Keep the list current while the page is open: the shop may confirm, pack or answer a
  // cancellation request at any moment. Live changes + a 15 second check + on returning to the tab.
  useEffect(() => {
    if (!user?.id) return
    let timer: number | undefined
    const refresh = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        if (navigator.onLine) void load(true)
      }, 300)
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh()
    }

    const channel = supabase
      .channel(`my-orders-${user.id}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'orders', filter: `user_id=eq.${user.id}` },
        refresh,
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'order_cancel_requests' }, refresh)
      .subscribe()
    const poll = window.setInterval(onVisible, 15000)

    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', refresh)
    return () => {
      window.clearTimeout(timer)
      window.clearInterval(poll)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', refresh)
      void supabase.removeChannel(channel)
    }
  }, [user?.id, load])

  // Messages clear themselves after a few seconds
  useAutoClear(notice, setNotice, 8000)
  useAutoClear(cancelMsg, setCancelMsg, 6000)
  useAutoClear(showPlaced, setShowPlaced, 6000)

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
      void load(true) // the order may have moved on; show its real state
    } finally {
      setRequesting(false)
    }
  }

  // Reorder skips the cart: it opens checkout (address, slot, payment) with these items
  async function onReorder(order: OrderRow) {
    setBusyId(order.id)
    setNotice('')
    setCancelMsg('')
    try {
      const plan = await planReorder(order)

      if (plan.items.length === 0) {
        setNotice(plan.notice || 'These items are not available right now.')
        return
      }

      const state: CheckoutState =
        plan.items.length === 1
          ? {
              buyNow: plan.items[0].product,
              buyNowQty: plan.items[0].qty,
              reorderNotice: plan.notice,
              fromOrders: true,
            }
          : { reorderItems: plan.items, reorderNotice: plan.notice, fromOrders: true }

      navigate('/checkout', { state })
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
      if (!navigator.onLine) {
        setNotice('Cancelling needs an internet connection.')
        return
      }

      // The shop may have confirmed the order while this page was open. Look again, then
      // offer the right next step instead of a dead end.
      const fresh = (await load(true))?.find(o => o.id === order.id)
      if (fresh && (fresh.status === 'confirmed' || fresh.status === 'packed')) {
        setNotice('The shop has just confirmed your order, so it needs their approval to cancel. You can send a request.')
        setRequestError('')
        setRequestTarget(fresh)
      } else if (fresh && fresh.status !== 'placed') {
        setNotice(`This order is now ${STATUS_LABEL[fresh.status].toLowerCase()} and can no longer be cancelled.`)
      } else {
        setNotice((e as Error).message)
      }
    } finally {
      setCancelling(false)
    }
  }

  const inProgress = orders.filter(o => ACTIVE.includes(o.status))
  const past = orders.filter(o => !ACTIVE.includes(o.status))

  function renderCard(o: OrderRow) {
    const cancelled = o.status === 'cancelled'
    const delivered = o.status === 'delivered'
    // "confirmed" sits between placed and packed on the progress bar
    const step = STATUS_STEPS.indexOf(o.status === 'confirmed' ? 'placed' : o.status)
    const count = o.order_items.reduce((n, i) => n + i.qty, 0)

    return (
      <li
        key={o.id}
        className="overflow-hidden rounded-2xl border border-line bg-white shadow-[0_1px_2px_rgb(15_42_28/0.04),0_8px_24px_-16px_rgb(15_42_28/0.25)]"
      >
        {/* Header: what was ordered, when, and the total */}
        <div className="flex items-start justify-between gap-3 p-4 pb-3">
          <div className="min-w-0">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${STATUS_STYLE[o.status]}`}
            >
              <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
              {STATUS_LABEL[o.status]}
            </span>
            <h2 className="mt-2 truncate text-base font-bold">{orderTitle(o)}</h2>
            <p className="text-sm text-ink-soft">
              {count} {count === 1 ? 'item' : 'items'} · {formatPlaced(o.created_at)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-lg font-extrabold">₹{o.total}</p>
            <div className="mt-1">
              <PaymentBadge method={o.payment_method} status={o.payment_status} />
            </div>
          </div>
        </div>

        {/* Products with pictures */}
        <ul className="divide-y divide-line border-y border-line bg-leaf-50/60">
          {o.order_items.map(i => (
            <li key={i.id} className="flex items-center gap-3 px-4 py-3">
              {i.image_url ? (
                <img
                  src={i.image_url}
                  alt=""
                  loading="lazy"
                  className="size-14 shrink-0 rounded-xl border border-line bg-white object-cover"
                />
              ) : (
                <div
                  aria-hidden="true"
                  className="grid size-14 shrink-0 place-items-center rounded-xl bg-leaf-100 text-xl font-bold text-leaf-700"
                >
                  {i.product_name[0]}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{i.product_name}</p>
                <p className="text-sm text-ink-soft">
                  {i.unit ? `${i.unit} · ` : ''}Qty {i.qty}
                </p>
              </div>
              <p className="font-semibold">₹{i.price * i.qty}</p>
            </li>
          ))}
        </ul>

        <div className="space-y-3 p-4">
          {/* Delivery */}
          {(o.delivery_date || o.delivery_slot) && !cancelled && (
            <p className="flex items-center gap-2 text-sm">
              <TruckIcon />
              <span className="text-ink-soft">{delivered ? 'Delivered for' : 'Delivery'}</span>
              <span className="font-semibold">
                {formatDelivery(o.delivery_date)}
                {o.delivery_slot ? ` · ${SLOT_LABEL[o.delivery_slot]}` : ''}
              </span>
            </p>
          )}

          {cancelled ? (
            <p role="status" className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-tomato-700">
              {cancelledOrderNotice(o)}
            </p>
          ) : (
            <ol className="flex pt-1" aria-label="Order progress">
              {STATUS_STEPS.map((st, idx) => {
                const done = delivered || idx < step
                const current = !delivered && idx === step
                return (
                  <li
                    key={st}
                    aria-current={current ? 'step' : undefined}
                    className="relative flex flex-1 flex-col items-center gap-1.5 text-center"
                  >
                    {idx > 0 && (
                      <span
                        aria-hidden="true"
                        className={`absolute left-[-50%] right-[50%] top-[11px] h-0.5 ${
                          idx <= step || delivered ? 'bg-leaf-600' : 'bg-line'
                        }`}
                      />
                    )}
                    <span
                      className={`relative z-10 grid size-6 place-items-center rounded-full border-2 ${
                        done
                          ? 'border-leaf-600 bg-leaf-600 text-white'
                          : current
                            ? 'border-leaf-600 bg-white ring-4 ring-leaf-600/15'
                            : 'border-line bg-white'
                      }`}
                    >
                      {done ? (
                        <CheckIcon />
                      ) : current ? (
                        <span className="size-2 rounded-full bg-leaf-600" />
                      ) : null}
                    </span>
                    <span
                      className={`text-[11px] leading-tight ${
                        done || current ? 'font-semibold text-ink' : 'text-ink-soft'
                      }`}
                    >
                      {STATUS_LABEL[st]}
                    </span>
                  </li>
                )
              })}
            </ol>
          )}

          <CancelRequestArea
            order={o}
            request={requests[o.id]}
            onRequest={target => {
              setRequestError('')
              setRequestTarget(target)
            }}
          />

          <div className="flex gap-2 pt-1">
            {o.status === 'placed' && (
              <button
                type="button"
                onClick={() => setCancelTarget(o)}
                className="h-11 flex-1 rounded-xl border border-field font-semibold text-tomato-700 hover:bg-red-50"
              >
                Cancel order
              </button>
            )}
            <button
              type="button"
              disabled={busyId === o.id}
              onClick={() => void onReorder(o)}
              className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-leaf-600 font-bold text-white shadow-sm hover:bg-leaf-700 disabled:cursor-progress disabled:opacity-75"
            >
              <RepeatIcon />
              {busyId === o.id ? 'Opening…' : 'Reorder'}
            </button>
          </div>
        </div>
      </li>
    )
  }

  return (
    <main className="mx-auto max-w-2xl space-y-5 p-4">
      <Link to="/products" className="link inline-flex min-h-11 items-center">
        ← Products
      </Link>
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight">Your orders</h1>
        <p className="text-sm text-ink-soft">Track deliveries and reorder your favourites.</p>
      </div>

      {showPlaced && (
        <p role="status" className="rounded-xl bg-leaf-100 p-3 font-semibold text-leaf-700">
          Order placed. Thank you!
        </p>
      )}

      {cancelMsg && (
        <p role="status" className="rounded-xl bg-leaf-100 p-3">{cancelMsg}</p>
      )}
      {notice && <p role="status" className="rounded-xl bg-amber-100 p-3 text-sm text-amber-900">{notice}</p>}

      <PendingOrders onOrderAppeared={() => void load()} />

      {loading && <p className="text-ink-soft">Loading…</p>}
      {!loading && orders.length === 0 && (
        <div className="rounded-2xl border border-dashed border-line p-8 text-center">
          <p className="font-bold">No orders yet</p>
          <p className="mt-1 text-sm text-ink-soft">Your orders will show up here.</p>
          <Link to="/products" className="link mt-3 inline-flex min-h-11 items-center">
            Start shopping
          </Link>
        </div>
      )}

      {inProgress.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-wide text-ink-soft">In progress</h2>
          <ul className="space-y-4">{inProgress.map(renderCard)}</ul>
        </section>
      )}

      {past.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-wide text-ink-soft">Past orders</h2>
          <ul className="space-y-4">{past.map(renderCard)}</ul>
        </section>
      )}

      <CancelRequestDialog
        key={requestTarget?.id ?? 'none'}
        open={requestTarget !== null}
        orderLabel=""
        busy={requesting}
        error={requestError}
        onSubmit={reason => void onRequestCancel(reason)}
        onClose={() => setRequestTarget(null)}
      />

      <ConfirmDialog
        open={cancelTarget !== null}
        title="Cancel this order?"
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
