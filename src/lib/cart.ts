import { supabase } from './supabase'
import type { CartItem, Product } from '../types'

const MAX_QTY = 10

interface Joined {
  id: string
  name: string
  price: number | string
  unit: string
  image_url: string | null
  stock: number
}
interface CartRow {
  qty: number
  product_id: string
  products: Joined | Joined[] | null
}

// Turn a product into a cart line (used by "Buy now")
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

// GET: the logged-in user's cart
export async function getCart(): Promise<CartItem[]> {
  const { data, error } = await supabase
    .from('cart_items')
    .select('qty, product_id, products(id, name, price, unit, image_url, stock)')
    .order('updated_at', { ascending: false })
  if (error) throw error

  const items: CartItem[] = []
  for (const row of (data ?? []) as unknown as CartRow[]) {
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

// POST (upsert): add, or increase the quantity, capped by stock and MAX_QTY
export async function addToCart(product: Product, qty = 1) {
  if (product.stock <= 0) return
  const limit = Math.min(MAX_QTY, product.stock)

  const { data: existing, error: readError } = await supabase
    .from('cart_items')
    .select('qty')
    .eq('product_id', product.id)
    .maybeSingle()
  if (readError) throw readError

  const newQty = Math.min((Number(existing?.qty) || 0) + qty, limit)
  const { error } = await supabase.from('cart_items').upsert(
    { product_id: product.id, qty: newQty, updated_at: new Date().toISOString() },
    { onConflict: 'user_id,product_id' },
  )
  if (error) throw error
}

// DELETE one product
export async function removeItem(productId: string) {
  const { error } = await supabase.from('cart_items').delete().eq('product_id', productId)
  if (error) throw error
}

// DELETE several products (used after an order is placed)
export async function removeFromCart(productIds: string[]) {
  if (productIds.length === 0) return
  const { error } = await supabase.from('cart_items').delete().in('product_id', productIds)
  if (error) throw error
}

// PATCH: change quantity (0 or less removes the item)
export async function setQty(productId: string, qty: number) {
  if (!Number.isFinite(qty) || qty <= 0) return removeItem(productId)
  const { error } = await supabase
    .from('cart_items')
    .update({ qty: Math.min(qty, MAX_QTY), updated_at: new Date().toISOString() })
    .eq('product_id', productId)
  if (error) throw error
}