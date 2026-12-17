import Dexie, { type Table } from 'dexie'
import type { CartItem, Product, Category } from '../types'
import type { Address, PlaceOrderInput } from './Orders'

export interface QueuedOrder {
  id?: number
  payload: PlaceOrderInput
  created_at: number
  error?: string
  fromCart?: boolean
  /** owner of the order: queued orders are only sent / shown for this user */
  user_id?: string
}

class DailyBasketDB extends Dexie {
  cart!: Table<CartItem, string>
  queuedOrders!: Table<QueuedOrder, number>
  products!: Table<Product, string>
  categories!: Table<Category, string>
  addresses!: Table<Address, string>

  constructor() {
    super('dailybasket')

    this.version(1).stores({
      cart: 'product_id',
      queuedOrders: '++id, created_at',
      products: 'id, category_id',
    })

    this.version(2).stores({
      cart: 'product_id',
      queuedOrders: '++id, created_at',
      products: 'id, category_id',
      categories: 'id',
    })

    this.version(3).stores({
      cart: 'product_id',
      queuedOrders: '++id, created_at',
      products: 'id, category_id',
      categories: 'id',
      addresses: 'id',
    })
  }
}

export const db = new DailyBasketDB()