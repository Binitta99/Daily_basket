import { db } from './db';
import type { Product } from '../types';

const MAX_QTY = 10;

export async function addToCart(product: Product, qty = 1) {
  if (product.stock <= 0) return;
  await db.transaction('rw', db.cart, async () => {
    const existing = await db.cart.get(product.id);
    const newQty = Math.min((existing?.qty ?? 0) + qty, MAX_QTY);
    await db.cart.put({
      product_id: product.id,
      name: product.name,
      price: product.price,
      unit: product.unit,
      image_url: product.image_url,
      qty: newQty,
    });
  });
}

export async function setQty(productId: string, qty: number) {
  if (qty <= 0) return db.cart.delete(productId);
  await db.cart.update(productId, { qty: Math.min(qty, MAX_QTY) });
}

export const removeItem = (productId: string) => db.cart.delete(productId);
export const clearCart = () => db.cart.clear();