import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { Logo } from '../components/Logo'
import {
  loadAllOrders,
  updateOrderStatus,
  STATUS_LABEL,
  SLOT_LABEL,
  STATUS_STEPS,
  type OrderRow
} from '../lib/Orders'
import {
  PAYMENT_ACTIONS,
  PAYMENT_LABEL,
  loadPayments,
  type PaymentAction,
  type PaymentRow,
  type PaymentStatus
} from '../lib/Payments'
import type { OrderStatus } from '../types'

function PaymentPanel({
  order,
  history,
  onChanged
}: {
  order: OrderRow
  history: PaymentRow[]
  onChanged: (orderId: string, status: PaymentStatus) => void
}) {
  const status = order.payment_status as PaymentStatus | undefined

  const [reference, setReference] = useState('')
  const [note, setNote] = useState('')
  const [armed, setArmed] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const actions = status ? PAYMENT_ACTIONS[status] : []
  const mode = order.payment_method === 'cod' ? 'cash' : 'razorpay'
  const fieldsShown = new Set(actions.flatMap(a => a.fields))

  async function run(action: PaymentAction) {
    // First click arms the action; second click sends it.
    if (armed !== action.key) {
      setArmed(action.key)
      return
    }

    setBusy(true)
    setError('')

    try {
      await action.run(order.id, { mode, reference, note })
      onChanged(order.id, action.to)
      setReference('')
      setNote('')
      setArmed(null)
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
        {order.payment_method === 'cod'
          ? 'Cash on Delivery: recorded as cash.'
          : 'Razorpay: recorded as razorpay.'}
      </p>

      {actions.length === 0 && (
        <p className="text-sm">
          This payment is refunded. No further changes are possible.
        </p>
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
            placeholder="Razorpay payment ID or UPI transaction ID"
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

      <div className="flex flex-wrap gap-2">
        {actions.map(action => (
          <button
            key={action.key}
            type="button"
            disabled={busy}
            onClick={() => void run(action)}
            className={
              action.danger && armed === action.key
                ? 'btn-primary text-tomato-700'
                : 'btn-primary'
            }
          >
            {armed === action.key
              ? `Confirm: ${action.label.toLowerCase()}`
              : action.label}
          </button>
        ))}

        {armed && (
          <button
            type="button"
            disabled={busy}
            onClick={() => setArmed(null)}
            className="font-semibold"
          >
            Cancel
          </button>
        )}
      </div>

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
  const { signOut } = useAuth()

  const [orders, setOrders] = useState<OrderRow[]>([])
  const [payments, setPayments] = useState<Record<string, PaymentRow[]>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState<string | null>(null)

  async function fetchOrders() {
    setLoading(true)
    setError('')

    try {
      const [result, paymentRows] = await Promise.all([
        loadAllOrders(),
        loadPayments().catch((): Record<string, PaymentRow[]> => ({}))
      ])
      setOrders(result)
      setPayments(paymentRows)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void fetchOrders()
  }, [])

  async function changeStatus(
    orderId: string,
    status: OrderStatus
  ) {
    setSaving(orderId)
    setError('')

    try {
      await updateOrderStatus(orderId, status)

      setOrders(previous =>
        previous.map(order =>
          order.id === orderId
            ? { ...order, status }
            : order
        )
      )
    } catch (e) {
      setError((e as Error).message)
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

  return (
    <main className="min-h-svh bg-leaf-50 p-4">
      <div className="mx-auto max-w-4xl space-y-5">

        <header className="flex items-center justify-between rounded-xl bg-white p-4">
          <Logo />

          <div className="flex flex-wrap items-center gap-3">
            <Link to="/admin/products" className="link">
              Products
            </Link>

            <button
              type="button"
              onClick={signOut}
              className="font-semibold"
            >
              Log out
            </button>
          </div>
        </header>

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

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {STATUS_STEPS.map(status => (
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

        {error && (
          <p role="alert" className="text-tomato-700">
            {error}
          </p>
        )}

        {loading && <p>Loading orders...</p>}

        {!loading && orders.length === 0 && !error && (
          <p className="rounded-xl bg-white p-5">
            No orders found.
          </p>
        )}

        <div className="space-y-4">
          {orders.map(order => (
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

                <p>
                  <strong>Payment:</strong>{' '}
                  {order.payment_method === 'cod'
                    ? 'Cash on Delivery'
                    : 'Razorpay'}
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
                  Update delivery status
                </label>

                <select
                  id={`status-${order.id}`}
                  value={order.status}
                  disabled={saving === order.id}
                  onChange={e =>
                    void changeStatus(
                      order.id,
                      e.target.value as OrderStatus
                    )
                  }
                  className="h-11 w-full rounded-xl border border-field bg-white px-3"
                >
                  {STATUS_STEPS.map(status => (
                    <option key={status} value={status}>
                      {STATUS_LABEL[status]}
                    </option>
                  ))}
                </select>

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
              />
            </section>
          ))}
        </div>
      </div>
    </main>
  )
}