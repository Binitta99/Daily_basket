import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { getCart, getLocalCart } from './cart'
import { CartContext } from './cart-context'
import type { CartItem } from '../types'

// Loads the cart once and shares it with every component inside it.
// It is mounted only for logged-in users, so each user gets their own cart.
// The cart is kept on the device, so it shows (and can be changed) offline.
export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([])
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    try {
      // 1. Show the saved cart straight away (works offline)
      setItems(await getLocalCart())
      setLoading(false)
      // 2. Send waiting changes and update from the server when online
      setItems(await getCart())
    } catch (e) {
      console.error('Could not load cart:', e)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()

    // Any change to the local cart (add, remove, order synced) updates the screen and badge
    const onChange = () => void getLocalCart().then(setItems)
    // Network is back: send waiting cart changes and refresh
    const onOnline = () => void refresh()

    window.addEventListener('cart-changed', onChange)
    window.addEventListener('online', onOnline)
    return () => {
      window.removeEventListener('cart-changed', onChange)
      window.removeEventListener('online', onOnline)
    }
  }, [refresh])

  // Number of different products in the cart (not the total quantity)
  const productCount = items.length
  const total = items.reduce((sum, i) => sum + i.qty * i.price, 0)

  return (
    <CartContext.Provider value={{ items, productCount, total, loading, refresh }}>
      {children}
    </CartContext.Provider>
  )
}
