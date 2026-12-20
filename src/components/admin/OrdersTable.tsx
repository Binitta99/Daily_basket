import type { KeyboardEvent } from 'react'
import PaymentBadge from '../PaymentBadge'
import { cn } from '../../lib/cn'
import type { CancelRequest, OrderRow } from '../../lib/Orders'
import { isPaidOnline } from '../../lib/Payments'
import OrderStatusBadge from './OrderStatusBadge'
import { ChevronRightIcon, SpinnerIcon } from './icons'
import {
  ACTION_LABEL,
  URGENT_AFTER_MIN,
  dayLabel,
  fmtDateTime,
  nextStep,
  orderLabel,
  rupees,
  slotShort,
  waitLabel,
  waitingMinutes
} from './orderHelpers'

interface Props {
  orders: OrderRow[]
  /** current time in ms (0 until the first tick) */
  now: number
  /** today as YYYY-MM-DD ('' until the first tick) */
  today: string
  savingId: string | null
  /** latest cancellation request per order id */
  requests: Record<string, CancelRequest>
  onOpen: (order: OrderRow) => void
  onAdvance: (order: OrderRow) => void
}

function ItemsSummary({ order }: { order: OrderRow }) {
  const first = order.order_items[0]
  if (!first) return <span className="text-ink-soft">No items</span>
  const more = order.order_items.length - 1

  return (
    <div className="max-w-[11rem]">
      <p className="truncate">
        {first.product_name} <span className="text-ink-soft">×{first.qty}</span>
      </p>
      {more > 0 && <p className="text-xs text-ink-soft">+{more} more</p>}
    </div>
  )
}

function PaymentCell({ order }: { order: OrderRow }) {
  return (
    <div className="space-y-1">
      <PaymentBadge method={order.payment_method} status={order.payment_status} variant="admin" />
      {order.status === 'cancelled' && isPaidOnline(order) && (
        <p className="text-xs font-bold text-tomato-700">Refund due</p>
      )}
    </div>
  )
}

function WaitingTag({ order, now }: { order: OrderRow; now: number }) {
  const min = waitingMinutes(order, now)
  if (min === null || min < URGENT_AFTER_MIN) return null
  return (
    <p className="mt-1 text-xs font-bold text-amber-800" title="This order has not been confirmed yet">
      Waiting {waitLabel(min)}
    </p>
  )
}

function CancelRequestedTag() {
  return (
    <p className="mt-1 inline-block rounded-full bg-tomato-600 px-2 py-0.5 text-xs font-bold text-white">
      Cancel requested
    </p>
  )
}

function ReviewButton({ order, onOpen }: { order: OrderRow; onOpen: (order: OrderRow) => void }) {
  return (
    <button
      type="button"
      onClick={e => {
        e.stopPropagation()
        onOpen(order)
      }}
      className="inline-flex h-10 items-center justify-center whitespace-nowrap rounded-lg border-2 border-amber-400 md:h-9 bg-amber-50 px-3 text-xs font-bold text-amber-900 transition-colors hover:bg-amber-100"
    >
      Review request
    </button>
  )
}

function AdvanceButton({
  order,
  busy,
  onAdvance
}: {
  order: OrderRow
  busy: boolean
  onAdvance: (order: OrderRow) => void
}) {
  const next = nextStep(order.status)
  if (!next) return null

  return (
    <button
      type="button"
      disabled={busy}
      onClick={e => {
        e.stopPropagation()
        onAdvance(order)
      }}
      className="inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-leaf-600 md:h-9 px-3 text-xs font-bold text-white transition-colors hover:bg-leaf-700 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {busy && <SpinnerIcon className="size-3.5" />}
      {ACTION_LABEL[next] ?? 'Next'}
    </button>
  )
}

/** Compact orders list: a table on desktop, stacked cards on phones. */
export default function OrdersTable({ orders, now, today, savingId, requests, onOpen, onAdvance }: Props) {
  function onRowKey(e: KeyboardEvent, order: OrderRow) {
    if (e.target !== e.currentTarget) return // keys meant for a button inside the row
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onOpen(order)
    }
  }

  return (
    <>
      {/* Desktop / tablet */}
      <div className="hidden overflow-hidden rounded-2xl border border-line bg-white md:block">
        <table className="w-full text-left text-sm">
          <thead className="bg-leaf-50 text-xs uppercase tracking-wide text-ink-soft">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">Order</th>
              <th scope="col" className="px-3 py-3 font-semibold">Customer</th>
              <th scope="col" className="px-3 py-3 font-semibold">Delivery</th>
              <th scope="col" className="px-3 py-3 font-semibold">Items</th>
              <th scope="col" className="px-3 py-3 text-right font-semibold">Total</th>
              <th scope="col" className="px-3 py-3 font-semibold">Payment</th>
              <th scope="col" className="px-3 py-3 font-semibold">Status</th>
              <th scope="col" className="px-3 py-3 text-right font-semibold">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>

          <tbody>
            {orders.map(order => {
              const waiting = waitingMinutes(order, now)
              const asked = requests[order.id]?.status === 'pending'
              const urgent = asked || (waiting !== null && waiting >= URGENT_AFTER_MIN)

              return (
                <tr
                  key={order.id}
                  tabIndex={0}
                  onClick={() => onOpen(order)}
                  onKeyDown={e => onRowKey(e, order)}
                  aria-label={`Open order ${orderLabel(order)}`}
                  className="cursor-pointer border-t border-line outline-none transition-colors hover:bg-leaf-50 focus-visible:bg-leaf-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-leaf-600"
                >
                  <td
                    className={cn(
                      'border-l-4 py-3 pl-3 pr-3 align-top',
                      urgent ? 'border-l-amber-400' : 'border-l-transparent'
                    )}
                  >
                    <p className="font-bold">{orderLabel(order)}</p>
                    <p className="whitespace-nowrap text-xs text-ink-soft">
                      {fmtDateTime(order.created_at)}
                    </p>
                  </td>

                  <td className="px-3 py-3 align-top">
                    <p className="max-w-[10rem] truncate font-semibold">{order.customer_name}</p>
                    <p className="text-xs text-ink-soft">{order.phone}</p>
                  </td>

                  <td className="px-3 py-3 align-top">
                    <p className="whitespace-nowrap font-semibold">
                      {dayLabel(order.delivery_date, today)}
                    </p>
                    <p className="text-xs text-ink-soft">{slotShort(order.delivery_slot)}</p>
                  </td>

                  <td className="px-3 py-3 align-top">
                    <ItemsSummary order={order} />
                  </td>

                  <td className="whitespace-nowrap px-3 py-3 text-right align-top font-bold">
                    {rupees(order.total)}
                  </td>

                  <td className="px-3 py-3 align-top">
                    <PaymentCell order={order} />
                  </td>

                  <td className="px-3 py-3 align-top">
                    <OrderStatusBadge status={order.status} />
                    {asked && <CancelRequestedTag />}
                    <WaitingTag order={order} now={now} />
                  </td>

                  <td className="px-3 py-3 align-top">
                    <div className="flex items-center justify-end gap-2">
                      {asked ? (
                        <ReviewButton order={order} onOpen={onOpen} />
                      ) : (
                        <AdvanceButton
                          order={order}
                          busy={savingId === order.id}
                          onAdvance={onAdvance}
                        />
                      )}
                      <ChevronRightIcon className="size-4 shrink-0 text-ink-soft" />
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Phones */}
      <ul className="space-y-3 md:hidden">
        {orders.map(order => {
          const waiting = waitingMinutes(order, now)
          const asked = requests[order.id]?.status === 'pending'
          const urgent = asked || (waiting !== null && waiting >= URGENT_AFTER_MIN)
          const next = nextStep(order.status)

          return (
            <li
              key={order.id}
              className={cn(
                'overflow-hidden rounded-2xl border bg-white',
                urgent ? 'border-amber-400' : 'border-line'
              )}
            >
              <button
                type="button"
                onClick={() => onOpen(order)}
                aria-label={`Open order ${orderLabel(order)}`}
                className="block w-full space-y-2 p-4 text-left transition-colors hover:bg-leaf-50"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-bold">{orderLabel(order)}</p>
                    <p className="text-xs text-ink-soft">{fmtDateTime(order.created_at)}</p>
                  </div>
                  <OrderStatusBadge status={order.status} />
                </div>

                <div className="flex items-baseline justify-between gap-3">
                  <p className="min-w-0 truncate font-semibold">{order.customer_name}</p>
                  <p className="shrink-0 font-bold">{rupees(order.total)}</p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-soft">
                  <span>
                    {dayLabel(order.delivery_date, today)} · {slotShort(order.delivery_slot)} ·{' '}
                    {order.order_items.length} {order.order_items.length === 1 ? 'item' : 'items'}
                  </span>
                  <PaymentCell order={order} />
                </div>

                {asked && (
                  <p className="text-xs font-bold text-tomato-700">Customer asked to cancel</p>
                )}
                {!asked && urgent && waiting !== null && (
                  <p className="text-xs font-bold text-amber-800">Waiting {waitLabel(waiting)}</p>
                )}
              </button>

              {(asked || next) && (
                <div className="border-t border-line px-4 py-2.5">
                  {asked ? (
                    <ReviewButton order={order} onOpen={onOpen} />
                  ) : (
                    <AdvanceButton
                      order={order}
                      busy={savingId === order.id}
                      onAdvance={onAdvance}
                    />
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </>
  )
}
