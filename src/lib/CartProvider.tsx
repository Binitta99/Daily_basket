import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { getCart } from './cart'
import { CartContext } from './cart-context'
import type { CartItem } from '../types'

// Loads the cart once and shares it with every component inside it.
// It is mounted only for logged-in users, so each user gets their own cart.
export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([])
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    try {
      setItems(await getCart())
    } catch (e) {
      console.error('Could not load cart:', e)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refresh()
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