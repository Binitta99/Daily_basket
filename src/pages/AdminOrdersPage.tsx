import { useCallback, useEffect, useRef, useState } from 'react'
import CopyId from '../components/CopyId'
import PaymentBadge from '../components/PaymentBadge'
import ConfirmDialog from '../components/ConfirmDialog'
import RefundButton from '../components/RefundButton'
import {
  cancelledBy,
  cancelReasonText,
  loadAllOrders,
  loadCancellations,
  updateOrderStatus,
  STATUS_LABEL,
  SLOT_LABEL,
  type CancelInfo,
  type OrderRow
} from '../lib/Orders'
import {
  ADMIN_PAY_TEXT,
  COD_MODES,
  COD_MODE_LABEL,
  PAYMENT_ACTIONS,
  PAYMENT_LABEL,
  isPaidOnline,
  loadPayments,
  paymentMethodLabel,
  type CodMode,
  type PaymentAction,
  type PaymentRow,
  type PaymentStatus
} from '../lib/Payments'
import type { OrderStatus, PaymentMethod } from '../types'

const METHODS: PaymentMethod[] = ['cod', 'razorpay']

// Order of the delivery flow; "cancelled" is a separate end state.
const FLOW: OrderStatus[] = ['placed', 'confirmed', 'packed', 'out_for_delivery', 'delivered']
const SUMMARY_STATUSES: OrderStatus[] = [...FLOW, 'cancelled']

/** What the admin may choose next: the current status, later steps, or cancel. */
function nextStatuses(current: OrderStatus): OrderStatus[] {
  if (current === 'cancelled' || current === 'delivered') return [current]
  const later = FLOW.slice(FLOW.indexOf(current) + 1)
  return [current, ...later, 'cancelled']
}

const CANCELLED_BY_LABEL = {
  customer: 'Cancelled by the customer',
  admin: 'Cancelled by an admin',
  system: 'Cancelled automatically'
} as const

function CancelledBanner({ order, info }: { order: OrderRow; info?: CancelInfo }) {
  const reason = cancelReasonText(info?.note ?? null)
  const online = order.payment_method === 'razorpay'

  let money = ''
  if (online && order.payment_status === 'paid') {
    money = 'The online payment has not been refunded yet. Use the Refund button below.'
  } else if (online && order.payment_status === 'refunded') {
    money = 'The online payment was refunded.'
  } else if (!online && order.payment_status === 'paid') {
    money = 'This COD order was marked paid. Record a refund below if the money was returned.'
  }

  return (
    <div role="status" className="space-y-1 rounded-xl bg-red-100 p-3 text-sm">
      <p className="font-bold text-tomato-700">Order cancelled</p>
      <p>
        {CANCELLED_BY_LABEL[cancelledBy(info?.note ?? null)]}
        {info ? ` · ${new Date(info.at).toLocaleString()}` : ''}
      </p>
      {reason && <p>Reason: {reason}</p>}
      {money && <p className="font-semibold">{money}</p>}
    </div>
  )
}
const PAY_STATUSES = Object.keys(PAYMENT_LABEL) as PaymentStatus[]

function PaymentPanel({
  order,
  history,
  onChanged,
  onRefunded
}: {
  order: OrderRow
  history: PaymentRow[]
  onChanged: (orderId: string, status: PaymentStatus) => void
  onRefunded: (orderId: string) => void
}) {
  const status = order.payment_status as PaymentStatus | undefined

  const [mode, setMode] = useState<CodMode>('cash')
  const [reference, setReference] = useState('')
  const [note, setNote] = useState('')
  const [chosen, setChosen] = useState('') // payment change picked in the dropdown
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const isCod = order.payment_method === 'cod'
  const allActions = status ? PAYMENT_ACTIONS[order.payment_method][status] : []
  // A cancelled order can no longer be marked paid or failed: only refunded.
  const actions =
    order.status === 'cancelled' ? allActions.filter(a => a.key === 'refund') : allActions
  const chosenAction: PaymentAction | undefined = actions.find(a => a.key === chosen)
  const needsMode = chosenAction?.key === 'paid' || chosenAction?.key === 'retry'
  const fieldsShown = new Set(chosenAction?.fields ?? [])

  async function save() {
    if (!chosenAction) return

    setBusy(true)
    setError('')

    try {
      await chosenAction.run(order.id, { mode, reference, note })
      onChanged(order.id, chosenAction.to)
      setReference('')
      setNote('')
      setMode('cash')
      setChosen('')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (!status) {
    return (
      <p className="text-sm text-tomato-700">
        Payment status was not loaded for this order.
      </p>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Payment</h3>

        <span className="rounded-full border border-line px-3 py-1 text-sm font-semibold">
          {PAYMENT_LABEL[status]}
        </span>
      </div>

      <p className="text-sm text-ink-soft">
        {isCod
          ? `Cash on Delivery: recorded as ${COD_MODE_LABEL[mode].toLowerCase()}.`
          : ADMIN_PAY_TEXT.onlineNote}
      </p>

      {!isCod && order.razorpay_payment_id && (
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <strong>Payment ID:</strong> <CopyId id={order.razorpay_payment_id} />
        </p>
      )}

      {!isCod && (
        <RefundButton
          target={{ kind: 'order', orderId: order.id, amount: Number(order.total) }}
          eligible={isPaidOnline(order)}
          onRefunded={t => t.kind === 'order' && onRefunded(t.orderId)}
        />
      )}

      {status === 'refunded' && (
        <p className="text-sm">
          This payment is refunded. No further changes are possible.
        </p>
      )}

      {actions.length > 0 && (
        <div>
          <label htmlFor={`paystatus-${order.id}`} className="text-sm font-semibold">
            Change payment status
          </label>

          <select
            id={`paystatus-${order.id}`}
            value={chosen}
            disabled={busy}
            onChange={e => setChosen(e.target.value)}
            className="h-11 w-full rounded-xl border border-field bg-white px-3"
          >
            <option value="">{PAYMENT_LABEL[status]} (current)</option>
            {actions.map(a => (
              <option key={a.key} value={a.key}>
                {PAYMENT_LABEL[a.to]}
              </option>
            ))}
          </select>
        </div>
      )}

      {needsMode && (
        <div>
          <label htmlFor={`mode-${order.id}`} className="text-sm font-semibold">
            Paid by
          </label>

          <select
            id={`mode-${order.id}`}
            value={mode}
            disabled={busy}
            onChange={e => setMode(e.target.value as CodMode)}
            className="h-11 w-full rounded-xl border border-field bg-white px-3"
          >
            {COD_MODES.map(m => (
              <option key={m} value={m}>{COD_MODE_LABEL[m]}</option>
            ))}
          </select>
        </div>
      )}

      {fieldsShown.has('reference') && (
        <div>
          <label
            htmlFor={`ref-${order.id}`}
            className="text-sm font-semibold"
          >
            Reference
          </label>

          <input
            id={`ref-${order.id}`}
            value={reference}
            disabled={busy}
            onChange={e => setReference(e.target.value)}
            placeholder="UPI transaction ID or receipt number (optional)"
            className="h-11 w-full rounded-xl border border-field bg-white px-3"
          />
        </div>
      )}

      {fieldsShown.has('note') && (
        <div>
          <label
            htmlFor={`note-${order.id}`}
            className="text-sm font-semibold"
          >
            Note
          </label>

          <input
            id={`note-${order.id}`}
            value={note}
            disabled={busy}
            onChange={e => setNote(e.target.value)}
            placeholder="Why you are making this change"
            className="h-11 w-full rounded-xl border border-field bg-white px-3"
          />
        </div>
      )}

      {chosenAction && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void save()}
            className={chosenAction.danger ? 'btn-primary text-tomato-700' : 'btn-primary'}
          >
            Save as {PAYMENT_LABEL[chosenAction.to]}
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => setChosen('')}
            className="font-semibold"
          >
            Cancel
          </button>
        </div>
      )}

      {busy && <p className="text-sm">Updating payment...</p>}

      {error && (
        <p role="alert" className="text-sm text-tomato-700">
          {error}
        </p>
      )}

      {history.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-sm font-semibold">
            Payment history
          </h4>

          <ul className="space-y-2 text-sm">
            {history.map(entry => (
              <li
                key={entry.id}
                className="flex flex-wrap justify-between gap-x-3 gap-y-1"
              >
                <span>
                  <strong className="capitalize">{entry.kind}</strong>
                  {entry.mode ? ` · ${entry.mode}` : ''}
                  {entry.reference ? ` · ${entry.reference}` : ''}
                  {entry.note ? ` · ${entry.note}` : ''}
                </span>

                <span className="text-ink-soft">
                  ₹{entry.amount} ·{' '}
                  {new Date(entry.created_at).toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<OrderRow[]>([])
  const [payments, setPayments] = useState<Record<string, PaymentRow[]>>({})
  const [cancellations, setCancellations] = useState<Record<string, CancelInfo>>({})
  const [cancelTarget, setCancelTarget] = useState<OrderRow | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState<string | null>(null)
  const [methodFilter, setMethodFilter] = useState<'all' | PaymentMethod>('all')
  const [payFilter, setPayFilter] = useState<'all' | PaymentStatus>('all')
  const seq = useRef(0)

  // `silent` keeps the list on screen (used after a refund so its message stays).
  const fetchOrders = useCallback(async (silent = false) => {
    const mine = ++seq.current // a newer request makes this one stale
    if (!silent) setLoading(true)
    setError('')

    try {
      const [result, paymentRows, cancelRows] = await Promise.all([
        loadAllOrders(),
        loadPayments().catch((): Record<string, PaymentRow[]> => ({})),
        loadCancellations().catch((): Record<string, CancelInfo> => ({}))
      ])
      if (mine !== seq.current) return
      setOrders(result)
      setPayments(paymentRows)
      setCancellations(cancelRows)
    } catch (e) {
      if (mine === seq.current) setError((e as Error).message)
    } finally {
      if (mine === seq.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    const counter = seq
    const first = window.setTimeout(() => void fetchOrders(), 0)
    return () => {
      window.clearTimeout(first)
      counter.current++ // ignore anything still in flight after leaving the page
    }
  }, [fetchOrders])

  // Filters combine; they run here, where all orders are already loaded.
  const visible = orders.filter(
    o =>
      (methodFilter === 'all' || o.payment_method === methodFilter) &&
      (payFilter === 'all' || o.payment_status === payFilter)
  )

  async function changeStatus(
    orderId: string,
    status: OrderStatus
  ) {
    if (status === 'placed') return
    setSaving(orderId)
    setError('')

    try {
      await updateOrderStatus(
        orderId,
        status,
        status === 'cancelled' ? 'Cancelled by customer' : undefined
      )

      setOrders(previous =>
        previous.map(order =>
          order.id === orderId
            ? { ...order, status }
            : order
        )
      )
      // a cancel returns stock and writes a history note: refetch so both show
      if (status === 'cancelled') void fetchOrders(true)
    } catch (e) {
      setError((e as Error).message)
      void fetchOrders(true) // put the dropdown back to what the database says
    } finally {
      setSaving(null)
    }
  }

  function paymentChanged(
    orderId: string,
    payment_status: PaymentStatus
  ) {
    setOrders(previous =>
      previous.map(order =>
        order.id === orderId
          ? { ...order, payment_status }
          : order
      )
    )

    // the database may have added a history row
    void loadPayments()
      .then(setPayments)
      .catch(() => undefined)
  }

  // Razorpay refund done: show it at once, then refetch orders and history.
  function refundDone(orderId: string) {
    setOrders(previous =>
      previous.map(order =>
        order.id === orderId ? { ...order, payment_status: 'refunded' } : order
      )
    )
    void fetchOrders(true)
  }

  return (
    <main className="p-4">
      <div className="mx-auto max-w-4xl space-y-5">

        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">
            Manage Orders
          </h1>

          <button
            type="button"
            onClick={() => void fetchOrders()}
            disabled={loading}
            className="btn-primary"
          >
            Refresh
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {SUMMARY_STATUSES.map(status => (
            <div
              key={status}
              className="rounded-xl bg-white p-3"
            >
              <p className="text-sm text-ink-soft">
                {STATUS_LABEL[status]}
              </p>

              <p className="text-2xl font-bold">
                {orders.filter(o => o.status === status).length}
              </p>
            </div>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="filter-method" className="text-sm font-semibold">
              Payment method
            </label>
            <select
              id="filter-method"
              value={methodFilter}
              onChange={e => setMethodFilter(e.target.value as 'all' | PaymentMethod)}
              className="h-11 w-full rounded-xl border border-field bg-white px-3"
            >
              <option value="all">All</option>
              {METHODS.map(m => (
                <option key={m} value={m}>{paymentMethodLabel(m, 'admin')}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="filter-payment" className="text-sm font-semibold">
              Payment status
            </label>
            <select
              id="filter-payment"
              value={payFilter}
              onChange={e => setPayFilter(e.target.value as 'all' | PaymentStatus)}
              className="h-11 w-full rounded-xl border border-field bg-white px-3"
            >
              <option value="all">All</option>
              {PAY_STATUSES.map(st => (
                <option key={st} value={st}>{PAYMENT_LABEL[st]}</option>
              ))}
            </select>
          </div>
        </div>

        {error && (
          <p role="alert" className="text-tomato-700">
            {error}
          </p>
        )}

        {loading && <p>Loading orders...</p>}

        {!loading && visible.length === 0 && !error && (
          <p className="rounded-xl bg-white p-5">
            {orders.length === 0 ? 'No orders found.' : 'No orders match these filters.'}
          </p>
        )}

        <div className="space-y-4">
          {visible.map(order => (
            <section
              key={order.id}
              className="space-y-3 rounded-2xl border border-line bg-white p-4"
            >
              <div className="flex flex-wrap justify-between gap-2">
                <h2 className="font-bold">
                  Order #{order.order_no ?? order.id.slice(0, 8)}
                </h2>

                <span className="text-sm text-ink-soft">
                  {new Date(order.created_at).toLocaleString()}
                </span>
              </div>

              {order.status === 'cancelled' && (
                <CancelledBanner order={order} info={cancellations[order.id]} />
              )}

              <div className="space-y-1 text-sm">
                <p>
                  <strong>Customer:</strong> {order.customer_name}
                </p>

                <p>
                  <strong>Phone:</strong> {order.phone}
                </p>

                <p>
                  <strong>Address:</strong> {order.address}
                </p>

                <p>
                  <strong>Delivery:</strong>{' '}
                  {order.delivery_date ?? 'Not specified'} ·{' '}
                  {SLOT_LABEL[order.delivery_slot]}
                </p>

                <p className="flex flex-wrap items-center gap-2">
                  <strong>Payment:</strong>
                  {order.payment_status ? (
                    <PaymentBadge
                      method={order.payment_method}
                      status={order.payment_status}
                      variant="admin"
                    />
                  ) : (
                    paymentMethodLabel(order.payment_method, 'admin')
                  )}
                  {order.payment_method === 'razorpay' && order.razorpay_payment_id && (
                    <CopyId id={order.razorpay_payment_id} />
                  )}
                </p>

                <p>
                  <strong>Notes:</strong>{' '}
                  {order.notes || 'None'}
                </p>
              </div>

              <hr />

              <h3 className="font-semibold">
                Ordered products
              </h3>

              <ul className="space-y-2 text-sm">
                {order.order_items.map(item => (
                  <li
                    key={item.id}
                    className="flex justify-between gap-2"
                  >
                    <span>
                      {item.product_name} × {item.qty}
                    </span>

                    <span>
                      ₹{item.price * item.qty}
                    </span>
                  </li>
                ))}
              </ul>

              <p className="flex justify-between font-bold">
                <span>Total amount</span>
                <span>₹{order.total}</span>
              </p>

              <hr />

              <div className="space-y-2">
                <label
                  htmlFor={`status-${order.id}`}
                  className="font-semibold"
                >
                  Delivery status
                </label>

                {order.status === 'cancelled' || order.status === 'delivered' ? (
                  <p
                    id={`status-${order.id}`}
                    className={`rounded-xl px-3 py-2 font-semibold ${
                      order.status === 'cancelled'
                        ? 'bg-red-100 text-tomato-700'
                        : 'bg-leaf-100 text-leaf-700'
                    }`}
                  >
                    {STATUS_LABEL[order.status]}
                  </p>
                ) : (
                  <select
                    id={`status-${order.id}`}
                    value={order.status}
                    disabled={saving === order.id}
                    onChange={e => {
                      const next = e.target.value as OrderStatus
                      if (next === 'cancelled') setCancelTarget(order)
                      else void changeStatus(order.id, next)
                    }}
                    className="h-11 w-full rounded-xl border border-field bg-white px-3"
                  >
                    {nextStatuses(order.status).map(status => (
                      <option key={status} value={status}>
                        {status === 'cancelled' ? 'Cancel order…' : STATUS_LABEL[status]}
                      </option>
                    ))}
                  </select>
                )}

                {saving === order.id && (
                  <p className="text-sm">
                    Updating status...
                  </p>
                )}
              </div>

              <hr />

              <PaymentPanel
                order={order}
                history={payments[order.id] ?? []}
                onChanged={paymentChanged}
                onRefunded={refundDone}
              />
            </section>
          ))}
        </div>
      </div>

      <ConfirmDialog
        open={cancelTarget !== null}
        title={`Cancel order${cancelTarget?.order_no ? ` #${cancelTarget.order_no}` : ''}?`}
        message={
          cancelTarget && isPaidOnline(cancelTarget)
            ? 'Stock will be returned. The customer paid online, so you must also refund the payment afterwards. This cannot be undone.'
            : 'Stock will be returned. This cannot be undone.'
        }
        confirmLabel="Cancel order"
        cancelLabel="Keep order"
        danger
        busy={saving === cancelTarget?.id}
        onConfirm={() => {
          const target = cancelTarget
          setCancelTarget(null)
          if (target) void changeStatus(target.id, 'cancelled')
        }}
        onCancel={() => setCancelTarget(null)}
      />
    </main>
  )
}