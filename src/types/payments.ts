// Typed payloads for every payment RPC / edge function (customer + admin).
// Orders: `total` is in rupees. checkout_sessions: `amount_paise` is in paise.
export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded'

/** Which audience a label is written for. */
export type PaymentVariant = 'customer' | 'admin'

export type PaymentTone = 'success' | 'neutral' | 'warning' | 'danger' | 'info'

// ---- Edge functions --------------------------------------------------------

export interface CreateRazorpayOrderRequest {
  source: 'cart' | 'buy_now'
  address_id: string
  delivery_slot: 'morning' | 'evening'
  delivery_date: string
  notes?: string
  product_id?: string
  qty?: number
  cart_product_ids?: string[]
}

export interface CreateRazorpayOrderResponse {
  session_id: string
  razorpay_order_id: string
  amount_paise: number
  key_id: string
}

export interface RazorpayVerifyRequest {
  session_id: string
  razorpay_order_id: string
  razorpay_payment_id: string
  razorpay_signature: string
}

export interface RazorpayVerifyResponse {
  status: 'completed' | 'refund_needed' | 'pending'
  order_id?: string
  order_no?: number
  reason?: string
}

export interface CancelPaidOrderRequest {
  order_id: string
  reason?: string
}

export interface CancelPaidOrderResponse {
  cancelled: true
  refund: { needed: boolean; started: boolean; amount_paise?: number }
}

/** Shape of every non-2xx edge-function reply. */
export interface EdgeErrorBody {
  error: string
}

// ---- Supabase RPCs ---------------------------------------------------------

export interface CancelCheckoutSessionArgs {
  p_session_id: string
}

export interface CancelOrderArgs {
  p_order_id: string
  p_reason: string
}

export type PendingPaymentState =
  | 'confirming'
  | 'failed'
  | 'refund_pending'
  | 'refunded'

/** Raw row returned by `my_pending_payments()`. */
export interface PendingPaymentRow {
  ret_session_id: string
  ret_state: PendingPaymentState
  ret_amount_paise: number | string
  ret_razorpay_order_id: string | null
  ret_has_payment: boolean
  ret_reason: string | null
  ret_created_at: string
}

/** Same row, camelCased and with numbers converted. */
export interface PendingPayment {
  sessionId: string
  state: PendingPaymentState
  amountPaise: number
  razorpayOrderId: string | null
  hasPayment: boolean
  reason: string | null
  createdAt: string
}

// ---- Razorpay checkout.js --------------------------------------------------

export interface RazorpaySuccessResponse {
  razorpay_payment_id: string
  razorpay_order_id: string
  razorpay_signature: string
}

export interface RazorpayFailedEvent {
  error: { code?: string; description?: string; reason?: string }
}

export interface RazorpayOptions {
  key: string
  amount: number
  currency: 'INR'
  order_id: string
  name: string
  prefill?: { name?: string; contact?: string; email?: string }
  theme?: { color?: string }
  handler: (response: RazorpaySuccessResponse) => void
  modal?: { ondismiss?: () => void; confirm_close?: boolean }
}

export interface RazorpayInstance {
  open: () => void
  close: () => void
  on: (event: 'payment.failed', cb: (e: RazorpayFailedEvent) => void) => void
}

export type RazorpayConstructor = new (options: RazorpayOptions) => RazorpayInstance
