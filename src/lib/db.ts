import Dexie, { type Table } from 'dexie';
import type { CartItem, NewOrder, Product } from '../types';

export interface QueuedOrder {
  id?: number;
  order: NewOrder;
  created_at: number;
}

class DailyBasketDB extends Dexie {
  cart!: Table<CartItem, string>;
  queuedOrders!: Table<QueuedOrder, number>;
  products!: Table<Product, string>;

  constructor() {
    super('dailybasket');
    this.version(1).stores({
      cart: 'product_id',
      queuedOrders: '++id, created_at',
      products: 'id, category_id',
    });
  }
}

export const db = new DailyBasketDB();