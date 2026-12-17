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

/** A cart change made on this device that still has to be sent to the server. */
export interface CartOp {
  id?: number
  type: 'set' | 'remove'
  product_id: string
  qty?: number
}

class DailyBasketDB extends Dexie {
  cart!: Table<CartItem, string>
  queuedOrders!: Table<QueuedOrder, number>
  products!: Table<Product, string>
  categories!: Table<Category, string>
  addresses!: Table<Address, string>
  cartOps!: Table<CartOp, number>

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

    this.version(4).stores({
      cart: 'product_id',
      queuedOrders: '++id, created_at',
      products: 'id, category_id',
      categories: 'id',
      addresses: 'id',
      cartOps: '++id',
    })
  }
}

export const db = new DailyBasketDB()