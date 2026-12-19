import { SLOT_LABEL, type OrderRow } from '../../lib/Orders'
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
