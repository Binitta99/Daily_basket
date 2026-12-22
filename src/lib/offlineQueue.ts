import { db } from './db'
import { supabase } from './supabase'
import { removeFromCart } from './cart'
import { placeOrder, type PlaceOrderInput } from './Orders'
import { isNetworkError } from './network'
import { PAY_TEXT, settlePaidSessions } from './Payments'

export { isNetworkError }

// Save an order on this device. fromCart = true means the bought items
// are removed from the cart once the order is really sent.
export async function queueOrder(payload: PlaceOrderInput, fromCart = true) {
  // getSession reads the saved session, so it works offline too
  const { data } = await supabase.auth.getSession()
  await db.queuedOrders.add({
    payload,
    created_at: Date.now(),
    fromCart,
    user_id: data.session?.user.id,
  })
}

let syncing = false

// Sends queued orders, oldest first. Returns how many were sent.
export async function syncQueuedOrders() {
  if (syncing || !navigator.onLine) return 0
  syncing = true
  let sent = 0
  try {
    const { data: auth } = await supabase.auth.getSession()
    const uid = auth.session?.user.id
    if (!uid) return 0
    const rows = await db.queuedOrders.orderBy('created_at').toArray()
    for (const row of rows) {
      // another user's order: never send it from this account
      if (row.user_id && row.user_id !== uid) continue
      if (row.error) continue // failed for a real reason: wait for Retry or Discard
      // hold the saved COD order if an online payment turns out to have succeeded
      if (await settlePaidSessions()) {
        await db.queuedOrders.update(row.id!, { error: PAY_TEXT.alreadyPaid })
        continue
      }
      try {
        await placeOrder(row.payload)
        await db.queuedOrders.delete(row.id!)
        sent++
        if (row.fromCart) {
          try {
            await removeFromCart(row.payload.items.map((i) => i.product_id))
          } catch (e) {
            console.error('Could not clear the cart after the queued order:', e)
          }
        }
      } catch (e) {
        if (isNetworkError(e)) break // still offline: try again later
        await db.queuedOrders.update(row.id!, { error: (e as Error).message })
      }
    }
  } finally {
    syncing = false
  }
  return sent
}

// Let the user try a failed order again
export async function retryQueuedOrder(id: number) {
  await db.queuedOrders.update(id, { error: undefined })
  return syncQueuedOrders()
}

export async function discardQueuedOrder(id: number) {
  await db.queuedOrders.delete(id)
}