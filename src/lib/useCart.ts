import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';

export function useCart() {
  const items = useLiveQuery(() => db.cart.toArray(), [], []);
  const count = items.reduce((n, i) => n + i.qty, 0);
  const total = items.reduce((sum, i) => sum + i.qty * i.price, 0);
  return { items, count, total };
}