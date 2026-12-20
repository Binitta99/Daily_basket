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

export interface AdminRefundRequest {
  order_id?: string
  session_id?: string
  note?: string
}

export interface AdminRefundResponse {
  ok: true
  refund_id: string
}

/** What a refund acts on: a paid online order, or a paid checkout session with no order. */
export type RefundTarget =
  | { kind: 'order'; orderId: string; amount: number }
  | { kind: 'session'; sessionId: string; amount: number }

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

/** Raw row returned by `admin_refund_queue()` (amount in rupees). */
export interface RefundQueueRow {
  rq_kind: 'session' | 'order'
  rq_session_id: string | null
  rq_order_id: string | null
  rq_order_no: number | string | null
  rq_customer_name: string
  rq_phone: string | null
  rq_amount: number | string
  rq_payment_id: string | null
  rq_reason: string | null
  rq_refund_error: string | null
  rq_attempts: number | null
  rq_created_at: string
}

/** Same row, camelCased, with the refund target ready to use. */
export interface RefundQueueItem {
  key: string
  target: RefundTarget
  orderNo: number | null
  customerName: string
  phone: string | null
  amount: number
  paymentId: string | null
  reason: string | null
  refundError: string | null
  attempts: number
  createdAt: string
}

/** Raw row returned by `admin_money_summary()` (rupees). */
export interface MoneySummaryRow {
  ms_method: 'cod' | 'razorpay'
  ms_collected: number | string
  ms_refunded: number | string
  ms_payments: number | string
  ms_to_collect: number | string
}

export interface MoneySummary {
  onlineCollected: number
  codCollected: number
  codToCollect: number
  refunded: number
}

/** Raw row returned by `admin_collection_summary()` (rupees). */
export interface CollectionRow {
  col_online: number | string
  col_cod: number | string
  col_refunded: number | string
  col_payments: number | string
  col_cod_pending: number | string
  col_cod_unpaid_delivered: number | string
  col_cod_unpaid_orders: number | string
}

/** What the dashboard shows for a period. All money is in rupees. */
export interface CollectionSummary {
  online: number
  cod: number
  /** online + COD collected in the period */
  total: number
  refunded: number
  /** collected minus refunded */
  net: number
  payments: number
  /** COD orders still unpaid (any status except cancelled) */
  codPending: number
  /** the part of codPending that is already delivered */
  codUnpaidDelivered: number
  codUnpaidOrders: number
}

// ---- Admin push alerts -----------------------------------------------------

export type AlertState = 'unsupported' | 'denied' | 'off' | 'on'

export interface PushSubscriptionInsert {
  endpoint: string
  user_id: string
  p256dh: string
  auth: string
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
