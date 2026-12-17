import { db } from './db'

/** Prefix of the per-user orders cache key used by OrdersPage. */
export const ORDERS_CACHE_PREFIX = 'orders-cache'

/**
 * Remove everything saved on this device that belongs to the signed-in user.
 * Called on logout (and when the session ends) so the next person who logs in
 * on the same browser never sees the previous user's data.
 * Queued offline orders are NOT cleared here: they are tagged with the user id
 * and only ever sent / shown for that user (see offlineQueue.ts).
 */
export function clearUserData() {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith(ORDERS_CACHE_PREFIX))
      .forEach((k) => localStorage.removeItem(k))
  } catch {
    /* storage unavailable: nothing to clear */
  }
  void db.addresses.clear().catch(() => {})
  void db.cart.clear().catch(() => {})
}
