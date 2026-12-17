import { supabase } from './supabase'
import type { CartItem, Product } from '../types'

const MAX_QTY = 10

// Shape of one row returned by the GET request (cart_items joined with products)
interface CartRow {
  qty: number
  product_id: string
  products:
    | { id: string; name: string; price: number | string; unit: string; image_url: string | null; stock: number }
    | { id: string; name: string; price: number | string; unit: string; image_url: string | null; stock: number }[]
    | null
}

// GET: the logged-in user's cart (row level security limits it to their own rows)
export async function getCart(): Promise<CartItem[]> {
  const { data, error } = await supabase
    .from('cart_items')
    .select('qty, product_id, products(id, name, price, unit, image_url, stock)')
    .order('updated_at', { ascending: false })
  if (error) throw error

  const rows = (data ?? []) as unknown as CartRow[]
  const items: CartItem[] = []

  for (const row of rows) {
    // The joined product can come back as an object or a one-item array
    const p = Array.isArray(row.products) ? row.products[0] : row.products
    if (!p) continue
    items.push({
      product_id: row.product_id,
      name: p.name,
      price: Number(p.price),
      unit: p.unit,
      image_url: p.image_url,
      qty: row.qty,
    })
  }
  return items
}

// POST (upsert): add the product, or increase its quantity if it is already in the cart
export async function addToCart(product: Product, qty = 1) {
  if (product.stock <= 0) return

  const { data: existing, error: readError } = await supabase
    .from('cart_items')
    .select('qty')
    .eq('product_id', product.id)
    .maybeSingle()
  if (readError) throw readError

  const newQty = Math.min((Number(existing?.qty) || 0) + qty, MAX_QTY)

  // user_id is not sent: the database fills it with auth.uid()
  const { error } = await supabase.from('cart_items').upsert(
    { product_id: product.id, qty: newQty, updated_at: new Date().toISOString() },
    { onConflict: 'user_id,product_id' },
  )
  if (error) throw error
}

// DELETE: remove one product from the cart
export async function removeItem(productId: string) {
  const { error } = await supabase.from('cart_items').delete().eq('product_id', productId)
  if (error) throw error
}

// PATCH: change the quantity (0 or less removes the item, because the table requires qty > 0)
export async function setQty(productId: string, qty: number) {
  if (!Number.isFinite(qty) || qty <= 0) return removeItem(productId)

  const { error } = await supabase
    .from('cart_items')
    .update({ qty: Math.min(qty, MAX_QTY), updated_at: new Date().toISOString() })
    .eq('product_id', productId)
  if (error) throw error
}
export async function clearCart() {
  const { error } = await supabase
    .from('cart_items')
    .delete()
    .gt('qty', 0)

  if (error) throw error
}

// DELETE: remove several products at once (used after an order is placed).
// Only the given products are removed, anything else in the cart stays.
export async function removeFromCart(productIds: string[]) {
  if (productIds.length === 0) return

  const { error } = await supabase
    .from('cart_items')
    .delete()
    .in('product_id', productIds)
  if (error) throw error
}

// Shape one product like a cart line, so checkout can treat "Buy now" as a one-item cart
export function toCartItem(product: Product, qty: number): CartItem {
  return {
    product_id: product.id,
    name: product.name,
    price: Number(product.price),
    unit: product.unit,
    image_url: product.image_url,
    qty,
  }
}
