import { createContext } from 'react'
import type { CartItem } from '../types'

export interface CartState {
  items: CartItem[]
  /** Number of different products in the cart, shown on the cart icon. */
  productCount: number
  total: number
  loading: boolean
  refresh: () => Promise<void>
}

export const CartContext = createContext<CartState | null>(null)