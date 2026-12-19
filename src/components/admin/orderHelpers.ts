import { STATUS_LABEL, SLOT_LABEL, type OrderRow } from '../../lib/Orders'
import { PAYMENT_LABEL, paymentMethodLabel } from '../../lib/Payments'
import type { OrderStatus } from '../../types'

/** Order of the delivery flow; "cancelled" is a separate end state. */
export const FLOW: OrderStatus[] = ['placed', 'confirmed', 'packed', 'out_for_delivery', 'delivered']
export const ALL_STATUSES: OrderStatus[] = [...FLOW, 'cancelled']

/** What the admin may choose next: the current status, later steps, or cancel. */
export function nextStatuses(current: OrderStatus): OrderStatus[] {
  if (current === 'cancelled' || current === 'delivered') return [current]
  return [current, ...FLOW.slice(FLOW.indexOf(current) + 1), 'cancelled']
}

/** The very next step in the flow, or null once an order is finished. */
export function nextStep(current: OrderStatus): OrderStatus | null {
  if (current === 'cancelled' || current === 'delivered') return null
  return FLOW[FLOW.indexOf(current) + 1] ?? null
}

/** Button text for moving an order INTO the given status. */
export const ACTION_LABEL: Partial<Record<OrderStatus, string>> = {
  confirmed: 'Confirm',
  packed: 'Mark packed',
  out_for_delivery: 'Out for delivery',
  delivered: 'Mark delivered'
}

export const STATUS_TONE: Record<OrderStatus, string> = {
  placed: 'bg-amber-100 text-amber-900',
  confirmed: 'bg-sky-100 text-sky-900',
  packed: 'bg-violet-100 text-violet-900',
  out_for_delivery: 'bg-teal-100 text-teal-900',
  delivered: 'bg-leaf-100 text-leaf-700',
  cancelled: 'bg-red-100 text-tomato-700'
}

export const STATUS_DOT: Record<OrderStatus, string> = {
  placed: 'bg-amber-500',
  confirmed: 'bg-sky-500',
  packed: 'bg-violet-500',
  out_for_delivery: 'bg-teal-500',
  delivered: 'bg-leaf-600',
  cancelled: 'bg-tomato-600'
}

/** A new order that nobody has confirmed after this many minutes is flagged. */
export const URGENT_AFTER_MIN = 30

// ---- Formatting --------------------------------------------------------------

export const rupees = (n: number | string) =>
  `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

export const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  })

export const fmtFullDateTime = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  })

/** Local calendar day as YYYY-MM-DD (delivery_date uses the same shape). */
export function isoOf(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${mm}-${dd}`
}

export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  return isoOf(new Date(y, m - 1, d + days))
}

/** "Today", "Tomorrow" or "21 Dec" for a YYYY-MM-DD string. */
export function dayLabel(iso: string | null, today: string): string {
  if (!iso) return 'Not set'
  if (today) {
    if (iso === today) return 'Today'
    if (iso === addDays(today, 1)) return 'Tomorrow'
    if (iso === addDays(today, -1)) return 'Yesterday'
  }
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}

export const slotShort = (slot: OrderRow['delivery_slot']) => SLOT_LABEL[slot].split(' ')[0]

/** Minutes a NEW order has been waiting for the admin; null for any other status. */
export function waitingMinutes(order: OrderRow, now: number): number | null {
  if (!now || order.status !== 'placed') return null
  return Math.max(0, Math.floor((now - new Date(order.created_at).getTime()) / 60000))
}

export function waitLabel(min: number): string {
  return min < 60 ? `${min}m` : `${Math.floor(min / 60)}h ${min % 60}m`
}

export const orderLabel = (o: Pick<OrderRow, 'id' | 'order_no'>) =>
  `#${o.order_no ?? o.id.slice(0, 8)}`

// ---- CSV export ----------------------------------------------------------------

const esc = (v: unknown) => {
  const s = String(v ?? '')
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

// Spreadsheet apps run text that starts with = + - @ as a formula.
const safe = (s: string) => (/^[=+\-@\t\r]/.test(s) ? `'${s}` : s)

export function downloadOrdersCsv(orders: OrderRow[]) {
  const head = [
    'Order', 'Placed at', 'Delivery date', 'Slot', 'Customer', 'Phone', 'Address',
    'Items', 'Total (INR)', 'Payment method', 'Payment status', 'Status', 'Notes'
  ]

  const rows = orders.map(o => [
    o.order_no ?? o.id,
    new Date(o.created_at).toLocaleString('en-IN'),
    o.delivery_date ?? '',
    SLOT_LABEL[o.delivery_slot],
    safe(o.customer_name),
    o.phone,
    safe(o.address),
    safe(o.order_items.map(i => `${i.product_name} x${i.qty}`).join('; ')),
    o.total,
    paymentMethodLabel(o.payment_method, 'admin'),
    PAYMENT_LABEL[o.payment_status] ?? o.payment_status,
    STATUS_LABEL[o.status],
    safe(o.notes ?? '')
  ])

  const text = [head, ...rows].map(r => r.map(esc).join(',')).join('\r\n')
  const blob = new Blob(['\ufeff' + text], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `orders-${isoOf(new Date())}.csv`
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
