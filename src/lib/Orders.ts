import { addToCart } from './cart'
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
  packed: 'Packed',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered'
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

// ADMIN: Update delivery status
export async function updateOrderStatus(
  orderId: string,
  status: OrderStatus
): Promise<void> {
  const { data, error } = await supabase
    .from('orders')
    .update({ status })
    .eq('id', orderId)
    .select('id')

  if (error) throw new Error(error.message)

  if (!data?.length) {
    throw new Error(
      'Could not update order. Check admin permissions.'
    )
  }
}

// CUSTOMER: Reorder previous products
export async function reorder(
  order: OrderRow
): Promise<{ added: number; skipped: string[] }> {
  const ids = order.order_items.flatMap(item =>
    item.product_id ? [item.product_id] : []
  )

  const { data, error } = await supabase
    .from('products')
    .select('*')
    .in('id', ids)
    .eq('is_active', true)

  if (error) throw new Error(error.message)

  const byId = new Map(
    ((data ?? []) as Product[]).map(product => [
      product.id,
      product
    ])
  )

  let added = 0
  const skipped: string[] = []

  for (const item of order.order_items) {
    const product = item.product_id
      ? byId.get(item.product_id)
      : undefined

    if (!product || product.stock <= 0) {
      skipped.push(item.product_name)
      continue
    }

    await addToCart(
      product,
      Math.min(item.qty, product.stock)
    )

    added += 1
  }

  return { added, skipped }
}