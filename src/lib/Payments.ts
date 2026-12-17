import { supabase } from './supabase' // change to wherever your Supabase client is exported
import { invokeEdge } from './edgeFn'
import type { PaymentMethod } from '../types'
import type {
  CancelPaidOrderRequest,
  CancelPaidOrderResponse,
  CreateRazorpayOrderRequest,
  CreateRazorpayOrderResponse,
  PaymentStatus,
  PaymentTone,
  PaymentVariant,
  PendingPayment,
  PendingPaymentRow,
  RazorpayVerifyRequest,
  RazorpayVerifyResponse
} from '../types/payments'

export type { PaymentStatus, PaymentTone, PaymentVariant }

// Admin wording (used by the admin orders page).
export const PAYMENT_LABEL: Record<PaymentStatus, string> = {
  pending: 'Pending',
  paid: 'Paid',
  failed: 'Failed',
  refunded: 'Refunded'
}

// ---- Money: the only place paise <-> rupees is converted --------------------

export const paiseToRupees = (paise: number) => paise / 100

/** ₹120 or ₹120.50 */
export const formatRupees = (rupees: number) =>
  `₹${Number.isInteger(rupees) ? rupees : rupees.toFixed(2)}`

const paise = (p: number | undefined) =>
  p === undefined ? 'Your payment' : formatRupees(paiseToRupees(p))

// ---- Labels, tones and messages (all payment wording lives here) ------------

export function paymentMethodLabel(
  method: PaymentMethod,
  variant: PaymentVariant = 'customer'
) {
  if (variant === 'admin') return method === 'razorpay' ? 'Razorpay' : 'COD'
  return method === 'razorpay' ? 'Online payment' : 'Cash on delivery'
}

export function paymentStatusLabel(
  status: PaymentStatus,
  variant: PaymentVariant = 'customer'
) {
  if (variant === 'customer' && status === 'paid') return 'Paid online'
  return PAYMENT_LABEL[status]
}

// What a badge says. Customers: "Paid online" / "Cash on delivery" / "Refunded".
// Admins: "Razorpay · Paid".
export function paymentBadgeLabel(
  method: PaymentMethod,
  status: PaymentStatus,
  variant: PaymentVariant = 'customer'
) {
  if (variant === 'admin') {
    return `${paymentMethodLabel(method, 'admin')} · ${paymentStatusLabel(status, 'admin')}`
  }
  if (status === 'refunded') return PAYMENT_LABEL.refunded
  if (method === 'cod') return paymentMethodLabel('cod')
  return status === 'paid' ? paymentStatusLabel('paid') : paymentMethodLabel('razorpay')
}

export function paymentTone(
  method: PaymentMethod,
  status: PaymentStatus,
  variant: PaymentVariant = 'customer'
): PaymentTone {
  if (status === 'refunded') return 'info'
  if (status === 'failed') return 'danger'
  if (status === 'paid') return 'success'
  // pending: cash on delivery is normal for customers, a to-do for admins
  return method === 'cod' && variant === 'customer' ? 'neutral' : 'warning'
}

/** Razorpay order that was paid and can be cancelled with a refund. */
export const isPaidOnline = (o: {
  payment_method: PaymentMethod
  payment_status: PaymentStatus
}) => o.payment_method === 'razorpay' && o.payment_status === 'paid'

export type RefundKind = 'sold_out' | 'started' | 'queued' | 'pending' | 'done'

export function refundMessage(
  kind: RefundKind,
  amountPaise?: number,
  variant: PaymentVariant = 'customer'
) {
  if (variant === 'admin') {
    switch (kind) {
      case 'started': return `${paise(amountPaise)} refund started with Razorpay.`
      case 'queued': return 'Order cancelled. Refund still to be processed.'
      case 'pending': return `${paise(amountPaise)} awaiting refund (order could not be completed).`
      case 'done': return `${paise(amountPaise)} refunded via Razorpay.`
      case 'sold_out': return 'Item sold out after payment. Refund needed.'
    }
  }
  switch (kind) {
    case 'sold_out':
      return 'One of your items just sold out. Your payment will be refunded in 5–7 days.'
    case 'started':
      return `${paise(amountPaise)} refund started, arrives in 5–7 days.`
    case 'queued':
      return 'Order cancelled. Your refund will be processed shortly.'
    case 'pending':
      return `Payment received but we couldn't complete your order. ${paise(amountPaise)} will be refunded in 5–7 days.`
    case 'done':
      return `${paise(amountPaise)} was refunded to your original payment method.`
  }
}

/** Banner text on the Orders page for one row of my_pending_payments. */
export function pendingPaymentMessage(p: PendingPayment) {
  switch (p.state) {
    case 'confirming':
      return p.hasPayment
        ? 'Payment received, confirming your order'
        : 'Confirming your payment…'
    case 'failed':
      return "Your payment didn't go through. No order was placed and your cart is unchanged. Retry from your cart."
    case 'refund_pending':
      return refundMessage('pending', p.amountPaise)
    case 'refunded':
      return refundMessage('done', p.amountPaise)
  }
}

export function cancelConfirmText(paidOnline: boolean, totalRupees: number) {
  return paidOnline
    ? `Cancel this order? ${formatRupees(totalRupees)} will be refunded to your original payment method in 5–7 days.`
    : 'Cancel this order?'
}

/** Checkout screen wording for online payment. */
export const PAY_TEXT = {
  razorpayLabel: 'Razorpay (UPI, cards, netbanking)',
  codLabel: 'Cash on Delivery',
  offlineHint: 'Online payment needs internet',
  loadFailed: "Couldn't open the payment window. Check your connection, or pay cash on delivery instead.",
  useCod: 'Use cash on delivery',
  starting: 'Starting payment…',
  payButton: (rupees: number) => `Pay with Razorpay · ${formatRupees(rupees)}`,
  waitingTitle: 'Waiting for payment',
  waitingBody: 'Complete the payment in the Razorpay window. Your cart is untouched.',
  reopen: 'Open payment window',
  cancel: 'Cancel payment',
  cancelling: 'Cancelling…',
  cancelFailed: "Couldn't cancel right now. Please try again.",
  confirmingTitle: 'Confirming your order…',
  confirmingBody: 'Please keep this screen open. Do not pay again.',
  notPlacedTitle: 'Order not placed',
  failedPrefix: 'Payment failed: ',
  viewOrders: 'View my orders'
}

type Details = { mode: string; reference: string; note: string }

// The database only accepts these moves, so the UI offers only these.
// pending -> paid | failed, failed -> paid (retry), paid -> refunded
export type PaymentAction = {
  key: string
  label: string
  to: PaymentStatus
  danger?: boolean
  fields: Array<'reference' | 'note'>
  run: (orderId: string, d: Details) => Promise<void>
}

// Empty values are left out so the function's own defaults apply.
function clean(args: Record<string, string>) {
  return Object.fromEntries(
    Object.entries(args).filter(([, v]) => v.trim() !== '')
  )
}

async function call(fn: string, args: Record<string, string>) {
  const { error } = await supabase.rpc(fn, clean(args))
  if (error) throw new Error(error.message)
}

// ---- Customer: online payment ------------------------------------------------

export const createRazorpayOrder = (req: CreateRazorpayOrderRequest) =>
  invokeEdge<CreateRazorpayOrderResponse>('create-razorpay-order', req)

export const verifyRazorpayPayment = (req: RazorpayVerifyRequest) =>
  invokeEdge<RazorpayVerifyResponse>('razorpay-verify', req)

export const cancelPaidOrder = (req: CancelPaidOrderRequest) =>
  invokeEdge<CancelPaidOrderResponse>('cancel-paid-order', req)

export const cancelCheckoutSession = (sessionId: string) =>
  call('cancel_checkout_session', { p_session_id: sessionId })

// COD or unpaid order
export const cancelOrder = (orderId: string, reason: string) =>
  call('cancel_order', { p_order_id: orderId, p_reason: reason })

export async function loadPendingPayments(): Promise<PendingPayment[]> {
  const { data, error } = await supabase.rpc('my_pending_payments')
  if (error) throw new Error(error.message)

  return ((data ?? []) as PendingPaymentRow[]).map(r => ({
    sessionId: r.ret_session_id,
    state: r.ret_state,
    amountPaise: Number(r.ret_amount_paise),
    razorpayOrderId: r.ret_razorpay_order_id,
    hasPayment: r.ret_has_payment,
    reason: r.ret_reason,
    createdAt: r.ret_created_at
  }))
}

const markPaid = (id: string, d: Details) =>
  call('admin_mark_paid', {
    p_order_id: id,
    p_mode: d.mode,
    p_reference: d.reference,
    p_note: d.note
  })

const markFailed = (id: string, d: Details) =>
  call('admin_mark_payment_failed', { p_order_id: id, p_note: d.note })

const refund = (id: string, d: Details) =>
  call('admin_refund_payment', {
    p_order_id: id,
    p_note: d.note,
    p_reference: d.reference
  })

// A row of the order_payments ledger.
export type PaymentRow = {
  id: string
  order_id: string
  kind: string
  amount: number | string | null
  mode: string | null
  reference: string | null
  note: string | null
  created_by: string | null
  created_at: string
}

export const PAYMENT_ACTIONS: Record<PaymentStatus, PaymentAction[]> = {
  pending: [
    { key: 'paid', label: 'Mark paid', to: 'paid', fields: ['reference', 'note'], run: markPaid },
    { key: 'failed', label: 'Mark failed', to: 'failed', danger: true, fields: ['note'], run: markFailed }
  ],
  failed: [
    { key: 'retry', label: 'Mark paid (retry)', to: 'paid', fields: ['reference', 'note'], run: markPaid }
  ],
  paid: [
    { key: 'refund', label: 'Refund', to: 'refunded', danger: true, fields: ['reference', 'note'], run: refund }
  ],
  refunded: []
}

// Payment history per order, newest first.
export async function loadPayments(): Promise<Record<string, PaymentRow[]>> {
  const { data, error } = await supabase
    .from('order_payments')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) throw new Error(error.message)

  const byOrder: Record<string, PaymentRow[]> = {}
  for (const row of (data ?? []) as PaymentRow[]) {
    ;(byOrder[row.order_id] ??= []).push(row)
  }
  return byOrder
}