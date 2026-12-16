import { createContext } from 'react'
import type { CartItem } from '../types'

export interface CartState {
  items: CartItem[]
  count: number
  total: number
  loading: boolean
  refresh: () => Promise<void>
}

export const CartContext = createContext<CartState | null>(null)