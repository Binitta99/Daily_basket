import { useEffect, useState, type ReactNode } from 'react'
import PaymentBadge from '../PaymentBadge'
import { cn } from '../../lib/cn'
import {
  STATUS_LABEL,
  SLOT_LABEL,
  cancelReasonText,
  cancelledBy,
  type CancelInfo,
  type OrderRow
} from '../../lib/Orders'
import type { PaymentRow, PaymentStatus } from '../../lib/Payments'
import { supabase } from '../../lib/supabase'
import type { OrderStatus } from '../../types'
import Drawer from './Drawer'
import OrderPaymentPanel from './OrderPaymentPanel'
import OrderStatusBadge from './OrderStatusBadge'
import { SpinnerIcon, XIcon } from './icons'
import type { ToastMessage } from './Toast'
import { controlClass } from './shared'
import {
  ACTION_LABEL,
  STATUS_DOT,
  dayLabel,
  fmtFullDateTime,
  nextStatuses,
  nextStep,
  orderLabel,
  rupees
} from './orderHelpers'

interface HistoryRow {
  status: OrderStatus
  note: string | null
  created_at: string
}

interface Props {
  order: OrderRow | null
  today: string
  cancellation?: CancelInfo
  payments: PaymentRow[]
  saving: boolean
  notice: ToastMessage | null
  onDismissNotice: () => void
  onClose: () => void
  /** the page asks for confirmation first when the new status is "cancelled" */
  onChangeStatus: (order: OrderRow, status: OrderStatus) => void
  onPaymentChanged: (orderId: string, status: PaymentStatus) => void
  onRefunded: (orderId: string) => void
}

const CANCELLED_BY_LABEL = {
  customer: 'Cancelled by the customer',
  admin: 'Cancelled by an admin',
  system: 'Cancelled automatically'
} as const

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-line bg-white p-4">
      <h3 className="mb-3 text-xs font-bold uppercase tracking-wide text-ink-soft">{title}</h3>
      {children}
    </section>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-0.5 py-2 sm:grid-cols-[7rem_1fr] sm:gap-3">
      <dt className="text-sm text-ink-soft">{label}</dt>
      <dd className="min-w-0 break-words text-sm font-medium">{children}</dd>
    </div>
  )
}

function CancelledBanner({ order, info }: { order: OrderRow; info?: CancelInfo }) {
  const reason = cancelReasonText(info?.note ?? null)
  const online = order.payment_method === 'razorpay'

  let money = ''
  if (online && order.payment_status === 'paid') {
    money = 'The online payment has not been refunded yet. Use the Refund button in the Payment section.'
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
        {info ? ` · ${fmtFullDateTime(info.at)}` : ''}
      </p>
      {reason && <p>Reason: {reason}</p>}
      {money && <p className="font-semibold">{money}</p>}
    </div>
  )
}

// Every status change of this order, oldest first. Reloads when the status changes.
function useOrderHistory(orderId: string | undefined, status: OrderStatus | undefined) {
  const [state, setState] = useState<{ key: string; rows: HistoryRow[] } | null>(null)
  const key = orderId && status ? `${orderId}:${status}` : ''

  useEffect(() => {
    if (!orderId || !key) return
    let alive = true

    void supabase
      .from('order_status_history')
      .select('status, note, created_at')
      .eq('order_id', orderId)
      .order('created_at', { ascending: true })
      .then(({ data, error }) => {
        if (!alive) return
        setState({ key, rows: error ? [] : ((data ?? []) as HistoryRow[]) })
      })

    return () => {
      alive = false
    }
  }, [orderId, key])

  return { rows: state?.key === key ? state.rows : null, loading: key !== '' && state?.key !== key }
}

function Timeline({ order }: { order: OrderRow }) {
  const { rows, loading } = useOrderHistory(order.id, order.status)

  if (loading) {
    return (
      <p className="flex items-center gap-2 text-sm text-ink-soft">
        <SpinnerIcon className="size-4" /> Loading timeline…
      </p>
    )
  }

  // fall back to the creation time if the history could not be read
  const items: HistoryRow[] =
    rows && rows.length > 0
      ? rows
      : [{ status: 'placed', note: null, created_at: order.created_at }]

  return (
    <ol className="space-y-0">
      {items.map((h, i) => (
        <li key={`${h.status}-${h.created_at}-${i}`} className="relative flex gap-3 pb-4 last:pb-0">
          {i < items.length - 1 && (
            <span aria-hidden="true" className="absolute left-[5px] top-4 h-full w-px bg-line" />
          )}
          <span
            aria-hidden="true"
            className={cn('relative mt-1.5 size-[11px] shrink-0 rounded-full', STATUS_DOT[h.status])}
          />
          <div className="min-w-0 text-sm">
            <p className="font-semibold">{STATUS_LABEL[h.status]}</p>
            <p className="text-xs text-ink-soft">{fmtFullDateTime(h.created_at)}</p>
            {h.note && <p className="mt-0.5 text-xs text-ink-soft">{h.note}</p>}
          </div>
        </li>
      ))}
    </ol>
  )
}

/** Slide-over with everything about one order, plus the actions on it. */
export default function OrderDetailDrawer({
  order,
  today,
  cancellation,
  payments,
  saving,
  notice,
  onDismissNotice,
  onClose,
  onChangeStatus,
  onPaymentChanged,
  onRefunded
}: Props) {
  const next = order ? nextStep(order.status) : null
  const finished = order?.status === 'cancelled' || order?.status === 'delivered'

  return (
    <Drawer
      open={order !== null}
      size="lg"
      title={order ? `Order ${orderLabel(order)}` : 'Order'}
      subtitle={order ? `Placed ${fmtFullDateTime(order.created_at)}` : undefined}
      onClose={onClose}
    >
      {order && (
        <>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-leaf-50 px-5 py-4">
            {notice && (
              <div
                role={notice.tone === 'error' ? 'alert' : 'status'}
                className={cn(
                  'flex items-start gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold',
                  notice.tone === 'error' ? 'bg-red-100 text-tomato-700' : 'bg-leaf-100 text-leaf-700'
                )}
              >
                <span className="min-w-0 flex-1">{notice.text}</span>
                <button
                  type="button"
                  onClick={onDismissNotice}
                  aria-label="Dismiss"
                  className="-my-1 -mr-1.5 inline-flex size-7 shrink-0 items-center justify-center rounded-lg hover:bg-black/5"
                >
                  <XIcon className="size-4" />
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <OrderStatusBadge status={order.status} />
              <PaymentBadge
                method={order.payment_method}
                status={order.payment_status}
                variant="admin"
              />
              <span className="ml-auto text-lg font-bold">{rupees(order.total)}</span>
            </div>

            {order.status === 'cancelled' && (
              <CancelledBanner order={order} info={cancellation} />
            )}

            <Section title="Delivery status">
              {finished ? (
                <p className="text-sm text-ink-soft">
                  This order is {STATUS_LABEL[order.status].toLowerCase()}, so its status can no longer
                  be changed.
                </p>
              ) : (
                <div className="space-y-1">
                  <label htmlFor={`status-${order.id}`} className="text-sm font-semibold">
                    Move order to
                  </label>
                  <select
                    id={`status-${order.id}`}
                    value={order.status}
                    disabled={saving}
                    onChange={e => {
                      const chosen = e.target.value as OrderStatus
                      if (chosen !== order.status) onChangeStatus(order, chosen)
                    }}
                    className={controlClass}
                  >
                    {nextStatuses(order.status).map(s => (
                      <option key={s} value={s}>
                        {s === 'cancelled'
                          ? 'Cancel order…'
                          : s === order.status
                            ? `${STATUS_LABEL[s]} (current)`
                            : STATUS_LABEL[s]}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </Section>

            <Section title="Customer & delivery">
              <dl className="divide-y divide-line">
                <Row label="Customer">{order.customer_name}</Row>
                <Row label="Phone">
                  <a href={`tel:${order.phone}`} className="link">{order.phone}</a>
                </Row>
                <Row label="Address">{order.address}</Row>
                <Row label="Delivery">
                  {dayLabel(order.delivery_date, today)}
                  {order.delivery_date ? ` (${order.delivery_date})` : ''} · {SLOT_LABEL[order.delivery_slot]}
                </Row>
                <Row label="Notes">{order.notes || 'None'}</Row>
              </dl>
            </Section>

            <Section title={`Ordered products (${order.order_items.length})`}>
              <ul className="divide-y divide-line text-sm">
                {order.order_items.map(item => (
                  <li key={item.id} className="flex items-start justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <p className="font-semibold">{item.product_name}</p>
                      <p className="text-xs text-ink-soft">
                        {rupees(item.price)}
                        {item.unit ? ` / ${item.unit}` : ''} × {item.qty}
                      </p>
                    </div>
                    <p className="shrink-0 font-semibold">{rupees(item.price * item.qty)}</p>
                  </li>
                ))}
              </ul>

              <p className="mt-2 flex justify-between border-t border-line pt-3 font-bold">
                <span>Total amount</span>
                <span>{rupees(order.total)}</span>
              </p>
            </Section>

            <Section title="Payment">
              <OrderPaymentPanel
                key={order.id}
                order={order}
                history={payments}
                onChanged={onPaymentChanged}
                onRefunded={onRefunded}
              />
            </Section>

            <Section title="Timeline">
              <Timeline order={order} />
            </Section>
          </div>

          {next && (
            <div className="shrink-0 border-t border-line bg-white px-5 py-3">
              <button
                type="button"
                disabled={saving}
                onClick={() => onChangeStatus(order, next)}
                className="btn-primary inline-flex items-center justify-center gap-2"
              >
                {saving && <SpinnerIcon className="size-4" />}
                {ACTION_LABEL[next] ?? 'Next step'}
                <span className="font-normal opacity-80">→ {STATUS_LABEL[next]}</span>
              </button>
            </div>
          )}
        </>
      )}
    </Drawer>
  )
}
