export type OrderStatus =
  | 'placed'
  | 'confirmed'
  | 'packed'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';
export type DeliverySlot = 'morning' | 'evening';
export type PaymentMethod = 'cod' | 'razorpay';

export interface Category {
  id: string;
  name: string;
  sort_order: number;
}

export interface Unit {
  code: string;
  label: string;
  allow_decimal: boolean;
  sort_order: number;
  is_active: boolean;
}

export interface Product {
  id: string;
  category_id: string | null;
  name: string;
  description: string | null;
  price: number;
  unit: string;               // display text built by the database, e.g. "500 ml"
  unit_value: number | null;  // numeric part, e.g. 500
  unit_type: string | null;   // unit code from the units table, e.g. "ml"
  stock: number;
  image_url: string | null;
  is_active: boolean;
  created_at: string;
}

export interface CartItem {          // stored in IndexedDB (Dexie)
  product_id: string;
  name: string;
  price: number;
  unit: string;
  image_url: string | null;
  qty: number;
  updated_at?: number;   // ms timestamp, used to sort the cart (newest first)
}

export interface Order {
  id: string;
  user_id: string | null;
  customer_name: string;
  phone: string;
  address: string;
  delivery_slot: DeliverySlot;
  payment_method: PaymentMethod;
  status: OrderStatus;
  total: number;
  created_at: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string | null;
  product_name: string;
  qty: number;
  price: number;
  unit?: string | null;
  image_url?: string | null;   // filled in from the product when orders are loaded
}

export interface NewOrder {          // what checkout sends (also queued offline)
  customer_name: string;
  phone: string;
  address: string;
  delivery_slot: DeliverySlot;
  payment_method: PaymentMethod;
  items: { product_id: string; product_name: string; qty: number; price: number }[];
}

/** Router state sent to /checkout when one product is bought with "Buy now". */
export interface CheckoutState {
  buyNow?: Product;
  /** Cart checkout for only these products (the "Buy" button on a cart row). Omit for the whole cart. */
  cartProductIds?: string[];
  /** Starting quantity for `buyNow` (used by Reorder). */
  buyNowQty?: number;
  /** Reorder with several products: only these are ordered, the cart is not used. */
  reorderItems?: { product: Product; qty: number }[];
  /** Short note shown at the top of checkout (e.g. an item was out of stock). */
  reorderNotice?: string;
  /** Opened from the Orders page, so the back link returns there. */
  fromOrders?: boolean;
}
