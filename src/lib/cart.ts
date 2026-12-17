import { db } from './db'
import { supabase } from './supabase'
import { isNetworkError } from './network'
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

// How the cart works (offline first):
//  - The cart is saved on this device (Dexie "cart" table). The screens always read from there,
//    so the cart shows and changes even with no internet.
//  - Every change is also written to "cartOps". When online, those changes are sent to
//    Supabase (flushCartOps). When offline they wait and are sent when the network is back.
//  - When online and nothing is waiting, getCart() copies the server cart to this device.

let changeCounter = 0 // goes up on every local change, so a slow server read never overwrites a newer change
let flushing = false

// Tells CartProvider (badge + cart page) that the local cart changed
const notify = () => window.dispatchEvent(new Event('cart-changed'))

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

// The cart saved on this device (newest first). Works offline.
export async function getLocalCart(): Promise<CartItem[]> {
  const rows = await db.cart.toArray()
  return rows.sort((a, b) => (b.updated_at ?? 0) - (a.updated_at ?? 0))
}

async function fetchServerCart(): Promise<CartItem[]> {
  const { data, error } = await supabase
    .from('cart_items')
    .select('qty, product_id, products(id, name, price, unit, image_url, stock)')
    .order('updated_at', { ascending: false })
  if (error) throw error

  const items: CartItem[] = []
  const base = Date.now()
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
      updated_at: base - items.length, // keeps the server order
    })
  }
  return items
}

// Send the waiting cart changes to Supabase, oldest first. Does nothing offline.
export async function flushCartOps() {
  if (flushing || !navigator.onLine) return
  flushing = true
  try {
    const { data: auth } = await supabase.auth.getSession()
    if (!auth.session) return

    for (;;) {
      const ops = await db.cartOps.orderBy('id').limit(50).toArray()
      if (ops.length === 0) break

      for (const op of ops) {
        try {
          if (op.type === 'set') {
            const { error } = await supabase.from('cart_items').upsert(
              { product_id: op.product_id, qty: op.qty, updated_at: new Date().toISOString() },
              { onConflict: 'user_id,product_id' },
            )
            if (error) throw error
          } else {
            const { error } = await supabase.from('cart_items').delete().eq('product_id', op.product_id)
            if (error) throw error
          }
          await db.cartOps.delete(op.id!)
        } catch (e) {
          if (isNetworkError(e)) return // still offline: try again later
          console.error('Dropped a cart change the server refused:', e)
          await db.cartOps.delete(op.id!) // a real error would block the queue forever
        }
      }
    }
  } finally {
    flushing = false
  }
}

// GET: the cart. Sends waiting changes first, then refreshes from the server if possible.
export async function getCart(): Promise<CartItem[]> {
  await flushCartOps()

  if (navigator.onLine && (await db.cartOps.count()) === 0) {
    const startedAt = changeCounter
    try {
      const items = await fetchServerCart()
      // only replace the local copy if nothing changed while we were loading
      if (startedAt === changeCounter && (await db.cartOps.count()) === 0) {
        await db.transaction('rw', db.cart, async () => {
          await db.cart.clear()
          await db.cart.bulkPut(items)
        })
      }
    } catch (e) {
      console.error('Could not load the cart from the server, using the saved copy:', e)
    }
  }

  return getLocalCart()
}

async function saveLine(item: CartItem) {
  changeCounter++
  await db.transaction('rw', db.cart, db.cartOps, async () => {
    await db.cart.put({ ...item, updated_at: Date.now() })
    await db.cartOps.add({ type: 'set', product_id: item.product_id, qty: item.qty })
  })
  notify()
  void flushCartOps()
}

// POST (upsert): add, or increase the quantity, capped by stock and MAX_QTY
export async function addToCart(product: Product, qty = 1) {
  if (product.stock <= 0) return
  const limit = Math.min(MAX_QTY, product.stock)
  const existing = await db.cart.get(product.id)
  const newQty = Math.min((existing?.qty ?? 0) + qty, limit)
  await saveLine(toCartItem(product, newQty))
}

// DELETE one product
export async function removeItem(productId: string) {
  await removeFromCart([productId])
}

// DELETE several products (also used after an order is placed)
export async function removeFromCart(productIds: string[]) {
  if (productIds.length === 0) return
  changeCounter++
  await db.transaction('rw', db.cart, db.cartOps, async () => {
    await db.cart.bulkDelete(productIds)
    await db.cartOps.bulkAdd(productIds.map((id) => ({ type: 'remove' as const, product_id: id })))
  })
  notify()
  void flushCartOps()
}

// PATCH: change quantity (0 or less removes the item)
export async function setQty(productId: string, qty: number) {
  if (!Number.isFinite(qty) || qty <= 0) return removeItem(productId)
  const existing = await db.cart.get(productId)
  if (!existing) return
  await saveLine({ ...existing, qty: Math.min(qty, MAX_QTY) })
}
