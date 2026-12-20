import { supabase } from './supabase'
import type { PaymentStatus } from './Payments'
import type {
  Order,
  OrderItem,
  OrderStatus,
  Product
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

interface ProductBits {
  image_url: string | null
  unit: string | null
}

/** Moves the joined product's image and unit onto each order line. */
function withProductBits(rows: unknown[]): OrderRow[] {
  type Raw = Omit<OrderRow, 'order_items'> & {
    order_items: (OrderItem & { products?: ProductBits | ProductBits[] | null })[]
  }

  return (rows as Raw[]).map(o => ({
    ...o,
    order_items: (o.order_items ?? []).map(({ products, ...item }) => {
      const p = Array.isArray(products) ? products[0] : products
      return {
        ...item,
        image_url: p?.image_url ?? null,
        unit: item.unit ?? p?.unit ?? null
      }
    })
  }))
}

// CUSTOMER: Load own orders (RLS must restrict customers)
export async function loadOrders(): Promise<OrderRow[]> {
  const withImages = await supabase
    .from('orders')
    .select('*, order_items(*, products(image_url, unit))')
    .order('created_at', { ascending: false })

  if (!withImages.error) return withProductBits(withImages.data ?? [])

  // The orders still show (without pictures) if the product join fails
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
}

export type CancelledBy = 'customer' | 'admin' | 'system'

export function cancelledBy(note: string | null): CancelledBy {
  const n = (note ?? '').toLowerCase()
  if (n.startsWith('cancelled by customer')) return 'customer'
  if (n.startsWith('auto-cancelled')) return 'system'
  return 'admin'
}

/** Customer's own words after "Cancelled by customer: ", if they gave any. */
export function cancelReasonText(note: string | null): string | null {
  if (!note) return null
  const m = note.match(/^cancelled by (?:customer|admin)(?: \(approved by admin\))?:\s*(.+)$/i)
  if (m) return m[1].trim()
  if (/^auto-cancelled:/i.test(note)) return note.replace(/^auto-cancelled:\s*/i, '').trim()
  return null
}

// ADMIN: when and why each cancelled order was cancelled (from the status history)
export async function loadCancellations(): Promise<Record<string, CancelInfo>> {
  const { data, error } = await supabase
    .from('order_status_history')
    .select('order_id, note, created_at')
    .eq('status', 'cancelled')
    .order('created_at', { ascending: false })

  if (error) throw new Error(error.message)

  const byOrder: Record<string, CancelInfo> = {}
  for (const r of (data ?? []) as Array<{ order_id: string; note: string | null; created_at: string }>) {
    byOrder[r.order_id] ??= { note: r.note, at: r.created_at }
  }
  return byOrder
}

// ---- Cancellation requests (confirmed / packed orders) -------------------------

export type CancelRequestStatus = 'pending' | 'approved' | 'rejected'

export interface CancelRequest {
  id: string
  order_id: string
  reason: string | null
  status: CancelRequestStatus
  admin_note: string | null
  created_at: string
  decided_at: string | null
}

const REQUEST_COLUMNS = 'id, order_id, reason, status, admin_note, created_at, decided_at'

/** Newest request per order; an open (pending) request always wins. */
function latestPerOrder(rows: CancelRequest[]): Record<string, CancelRequest> {
  const byOrder: Record<string, CancelRequest> = {}
  for (const r of rows) {
    const current = byOrder[r.order_id]
    if (!current || (r.status === 'pending' && current.status !== 'pending')) {
      byOrder[r.order_id] = r
    }
  }
  return byOrder
}

// CUSTOMER (own requests) and ADMIN (all requests): row level security decides
export async function loadCancelRequests(): Promise<Record<string, CancelRequest>> {
  const { data, error } = await supabase
    .from('order_cancel_requests')
    .select(REQUEST_COLUMNS)
    .order('created_at', { ascending: false })

  if (error) throw new Error(error.message)

  return latestPerOrder((data ?? []) as CancelRequest[])
}

// CUSTOMER: ask to cancel a confirmed or packed order
export async function requestCancellation(orderId: string, reason: string): Promise<void> {
  const { error } = await supabase.rpc('request_order_cancellation', {
    p_order_id: orderId,
    p_reason: reason.trim()
  })

  if (error) throw new Error(error.message)
}

// ADMIN: approve (cancels the order and returns stock) or reject (note required)
export async function decideCancellation(
  requestId: string,
  approve: boolean,
  note?: string
): Promise<void> {
  const { error } = await supabase.rpc('admin_decide_cancellation', {
    p_request_id: requestId,
    p_approve: approve,
    p_note: note?.trim() || null
  })

  if (error) throw new Error(error.message)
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

export interface ReorderPlan {
  /** products that can be ordered again, with the quantity to start with */
  items: { product: Product; qty: number }[]
  /** one short sentence about anything that changed, or '' */
  notice: string
}

const REORDER_MAX_QTY = 10

// CUSTOMER: Reorder - works out what can be ordered again. Nothing is saved and
// the cart is not touched: the result goes straight to the checkout page.
export async function planReorder(order: OrderRow): Promise<ReorderPlan> {
  const ids = order.order_items
    .map(i => i.product_id)
    .filter((id): id is string => !!id)

  const { data, error } = ids.length
    ? await supabase.from('products').select('*').in('id', ids)
    : { data: [], error: null }

  if (error) throw new Error(error.message)

  const byId = new Map((data as Product[]).map(p => [p.id, p]))
  const items: ReorderPlan['items'] = []
  const problems: string[] = []

  for (const line of order.order_items) {
    const product = line.product_id ? byId.get(line.product_id) : undefined

    if (!product || !product.is_active) {
      problems.push(`${line.product_name} is no longer available`)
      continue
    }
    if (product.stock <= 0) {
      problems.push(`${product.name} is out of stock`)
      continue
    }

    const qty = Math.min(line.qty, REORDER_MAX_QTY, product.stock)
    if (qty < line.qty) problems.push(`${product.name} is limited to ${qty}`)
    if (Number(product.price) !== Number(line.price)) {
      problems.push(`${product.name} is now ₹${product.price}`)
    }

    items.push({ product, qty })
  }

  return { items, notice: problems.length ? `${problems.join('. ')}.` : '' }
}
