import { supabase } from './supabase'
import type { PaymentStatus } from './Payments'
import type {
  Order,
  OrderItem,
  OrderStatus
} from '../types'

export interface Address {
  id: string
  full_name: string
  phone: string
  address: string
}

export type OrderRow = Order & {
  order_no: number | null
  delivery_date: string | null
  notes: string | null
  payment_status: PaymentStatus
  razorpay_payment_id: string | null
  order_items: OrderItem[]
}

export const STATUS_STEPS: OrderStatus[] = [
  'placed',
  'packed',
  'out_for_delivery',
  'delivered'
]

export const STATUS_LABEL: Record<OrderStatus, string> = {
  placed: 'Placed',
  confirmed: 'Confirmed',
  packed: 'Packed',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled'
}

export const SLOT_LABEL = {
  morning: 'Morning 6–9 am',
  evening: 'Evening 5–8 pm'
}

const ADDRESS_COLUMNS = 'id, full_name, phone, address'

// CUSTOMER: Load saved addresses
export async function listAddresses(): Promise<Address[]> {
  const { data, error } = await supabase
    .from('addresses')
    .select(ADDRESS_COLUMNS)

  if (error) throw new Error(error.message)

  return (data ?? []) as Address[]
}

// CUSTOMER: Add address
export async function addAddress(
  input: Omit<Address, 'id'>
): Promise<Address> {
  const { data: auth } = await supabase.auth.getUser()

  if (!auth.user) {
    throw new Error('Please log in again.')
  }

  const { data, error } = await supabase
    .from('addresses')
    .insert({
      ...input,
      user_id: auth.user.id
    })
    .select(ADDRESS_COLUMNS)
    .single()

  if (error) throw new Error(error.message)

  return data as Address
}

// CUSTOMER: Delete address
export async function deleteAddress(id: string) {
  const { error } = await supabase
    .from('addresses')
    .delete()
    .eq('id', id)

  if (error) throw new Error(error.message)
}

export interface PlaceOrderInput {
  addressId: string
  slot: 'morning' | 'evening'
  date: string
  notes: string
  items: {
    product_id: string
    qty: number
  }[]
}

// CUSTOMER: Place order
export async function placeOrder(
  input: PlaceOrderInput
): Promise<number | null> {
  const { data, error } = await supabase.rpc('place_order', {
    p_address_id: input.addressId,
    p_delivery_slot: input.slot,
    p_payment_method: 'cod',
    p_items: input.items,
    p_delivery_date: input.date,
    p_notes: input.notes.trim() || null
  })

  if (error) throw new Error(error.message)

  const row = Array.isArray(data) ? data[0] : data

  return (row?.new_order_no as number | undefined) ?? null
}

// CUSTOMER: Load own orders (RLS must restrict customers)
export async function loadOrders(): Promise<OrderRow[]> {
  const { data, error } = await supabase
    .from('orders')
    .select('*, order_items(*)')
    .order('created_at', { ascending: false })

  if (error) throw new Error(error.message)

  return (data ?? []) as OrderRow[]
}

// ADMIN: Load all orders (admin RLS policy required)
export async function loadAllOrders(): Promise<OrderRow[]> {
  const { data, error } = await supabase
    .from('orders')
    .select('*, order_items(*)')
    .order('created_at', { ascending: false })

  if (error) throw new Error(error.message)

  return (data ?? []) as OrderRow[]
}

// ADMIN: Update delivery status (or cancel) through the database function,
// which only allows moving forward and records the note in the order history.
export async function updateOrderStatus(
  orderId: string,
  status: Exclude<OrderStatus, 'placed'>,
  note?: string
): Promise<void> {
  const { error } = await supabase.rpc('admin_set_order_status', {
    p_order_id: orderId,
    p_status: status,
    p_note: note?.trim() || null
  })

  if (error) throw new Error(error.message)
}

export interface CancelInfo {
  /** history note, e.g. "Cancelled by customer: changed my mind" */
  note: string | null
  at: string
  /** who made the change (null when the server did it on the customer's behalf) */
  changedBy: string | null
}

export type CancelledBy = 'customer' | 'admin' | 'system' | 'unknown'

/** Never guesses: says "unknown" when the history does not tell. */
export function cancelledBy(info: CancelInfo | undefined, orderUserId: string | null): CancelledBy {
  if (!info) return 'unknown'
  const n = (info.note ?? '').toLowerCase()
  if (n.startsWith('cancelled by customer')) return 'customer'
  if (n.startsWith('auto-cancelled')) return 'system'
  if (n.startsWith('cancelled by admin')) return 'admin'
  if (info.changedBy) return info.changedBy === orderUserId ? 'customer' : 'admin'
  return 'unknown'
}

/** The reason after "Cancelled by customer: ", if the customer gave a real one. */
export function cancelReasonText(note: string | null): string | null {
  if (!note) return null
  let reason: string | null = null
  const m = note.match(/^cancelled by (?:customer|admin):\s*(.+)$/i)
  if (m) reason = m[1].trim()
  else if (/^auto-cancelled:/i.test(note)) reason = note.replace(/^auto-cancelled:\s*/i, '').trim()
  if (!reason || /^cancelled by (customer|admin)$/i.test(reason)) return null
  return reason
}

// ADMIN: when, by whom and why each cancelled order was cancelled (status history)
export async function loadCancellations(): Promise<Record<string, CancelInfo>> {
  const { data, error } = await supabase
    .from('order_status_history')
    .select('order_id, note, created_at, changed_by')
    .eq('status', 'cancelled')
    .order('created_at', { ascending: false })

  if (error) throw new Error(error.message)

  const byOrder: Record<string, CancelInfo> = {}
  for (const r of (data ?? []) as Array<{
    order_id: string
    note: string | null
    created_at: string
    changed_by: string | null
  }>) {
    byOrder[r.order_id] ??= { note: r.note, at: r.created_at, changedBy: r.changed_by }
  }
  return byOrder
}

export type ReorderStatus =
  | 'added'
  | 'reduced'
  | 'out_of_stock'
  | 'unavailable'

export interface ReorderLine {
  product_id: string | null
  name: string
  unit: string | null
  requested: number
  added: number
  cartQty: number
  status: ReorderStatus
  oldPrice: number
  newPrice: number | null
  priceChanged: boolean
}

export interface ReorderResult {
  lines: ReorderLine[]
  /** products put into the cart (fully or partly) */
  added: number
  /** true when everything went in exactly as before */
  clean: boolean
}

interface ReorderRpcRow {
  ret_product_id: string | null
  ret_product_name: string
  ret_unit: string | null
  ret_requested: number
  ret_added: number
  ret_cart_qty: number
  ret_status: ReorderStatus
  ret_old_price: number | string
  ret_new_price: number | string | null
}

// CUSTOMER: Reorder - the database copies the order into the cart in one call
export async function reorder(orderId: string): Promise<ReorderResult> {
  const { data, error } = await supabase.rpc('reorder_to_cart', {
    p_order_id: orderId
  })

  if (error) throw new Error(error.message)

  const lines: ReorderLine[] = ((data ?? []) as ReorderRpcRow[]).map(r => {
    const oldPrice = Number(r.ret_old_price)
    const newPrice = r.ret_new_price === null ? null : Number(r.ret_new_price)

    return {
      product_id: r.ret_product_id,
      name: r.ret_product_name,
      unit: r.ret_unit,
      requested: r.ret_requested,
      added: r.ret_added,
      cartQty: r.ret_cart_qty,
      status: r.ret_status,
      oldPrice,
      newPrice,
      priceChanged: newPrice !== null && newPrice !== oldPrice
    }
  })

  const inCart = lines.filter(
    l => l.status === 'added' || l.status === 'reduced'
  )

  return {
    lines,
    added: inCart.length,
    clean:
      lines.length > 0 &&
      lines.every(l => l.status === 'added' && !l.priceChanged)
  }
}
