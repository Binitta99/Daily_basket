import { supabase } from './supabase' // change to wherever your Supabase client is exported
import { invokeEdge } from './edgeFn'
import type { PaymentMethod } from '../types'
import type {
  AdminRefundRequest,
  AdminRefundResponse,
  CancelPaidOrderRequest,
  CancelPaidOrderResponse,
  CreateRazorpayOrderRequest,
  CreateRazorpayOrderResponse,
  CollectionRow,
  CollectionSummary,
  MoneySummary,
  MoneySummaryRow,
  PaymentStatus,
  PaymentTone,
  PaymentVariant,
  PendingPayment,
  PendingPaymentRow,
  RazorpayVerifyRequest,
  RazorpayVerifyResponse,
  RefundQueueItem,
  RefundQueueRow,
  RefundTarget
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

/** Line shown on a cancelled order card (customer side). */
export function cancelledOrderNotice(o: {
  payment_method: PaymentMethod
  payment_status: PaymentStatus
  total: number | string
}) {
  const amount = formatRupees(Number(o.total))
  if (o.payment_method === 'razorpay') {
    if (o.payment_status === 'refunded') {
      return `Order cancelled. ${amount} was refunded to your original payment method.`
    }
    if (o.payment_status === 'paid') {
      return `Order cancelled. Your refund of ${amount} is being processed and arrives in 5–7 days.`
    }
    return 'Order cancelled. No payment was taken.'
  }
  if (o.payment_status === 'refunded') return `Order cancelled. ${amount} was refunded.`
  return 'Order cancelled.'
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
  alreadyPaid: 'Your earlier online payment has now created an order. Check My orders before ordering again.',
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

/** Modes the database accepts for a manual (COD) payment. */
export const COD_MODES = ['cash', 'upi', 'card', 'other'] as const
export type CodMode = (typeof COD_MODES)[number]
export const COD_MODE_LABEL: Record<CodMode, string> = {
  cash: 'Cash',
  upi: 'UPI',
  card: 'Card',
  other: 'Other'
}

/** Admin wording for refunds and online orders. */
export const ADMIN_PAY_TEXT = {
  onlineNote: 'Online payment, updated automatically.',
  refund: 'Refund',
  refunding: 'Refunding…',
  retryRefund: 'Retry refund',
  confirmTitle: 'Refund this payment?',
  confirmLabel: 'Refund',
  noOrder: 'No order (sold out)',
  noRefunds: 'No refunds pending.',
  copied: 'Copied',
  copyFailed: "Couldn't copy",
  refunded: (rupees: number) => `Refunded ${formatRupees(rupees)}`,
  confirmText: (rupees: number) =>
    `${formatRupees(rupees)} will be sent back to the customer through Razorpay. This cannot be undone.`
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

/** Server asks Razorpay if a session was paid. Needs no response from the payment window. */
export const reconcilePayment = (sessionId: string) =>
  invokeEdge<RazorpayVerifyResponse>('razorpay-reconcile', { session_id: sessionId })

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

/** Turns any paid-but-unconfirmed session into its order. True if one was found. */
export async function settlePaidSessions(): Promise<boolean> {
  try {
    const waiting = (await loadPendingPayments()).filter(p => p.state === 'confirming')
    const results = await Promise.allSettled(waiting.map(p => reconcilePayment(p.sessionId)))
    return results.some(r => r.status === 'fulfilled' && r.value.status === 'completed')
  } catch {
    return false // cannot check: do not block the order
  }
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

const COD_ACTIONS: Record<PaymentStatus, PaymentAction[]> = {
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

// Razorpay orders: the webhook owns every state change and refunds go through
// the admin-refund edge function (RefundButton), so no manual action exists.
const NO_ACTIONS: Record<PaymentStatus, PaymentAction[]> = {
  pending: [],
  failed: [],
  paid: [],
  refunded: []
}

export const PAYMENT_ACTIONS: Record<PaymentMethod, Record<PaymentStatus, PaymentAction[]>> = {
  cod: COD_ACTIONS,
  razorpay: NO_ACTIONS
}

// ---- Admin: refunds, queue and money -----------------------------------------

/** Razorpay refund (Razorpay first, then the ledger). Orders and paid sessions share it. */
export const refundOnline = (target: RefundTarget, note?: string) => {
  const req: AdminRefundRequest =
    target.kind === 'order'
      ? { order_id: target.orderId }
      : { session_id: target.sessionId }
  if (note?.trim()) req.note = note.trim()
  return invokeEdge<AdminRefundResponse>('admin-refund', req)
}

export async function loadRefundQueue(): Promise<RefundQueueItem[]> {
  const { data, error } = await supabase.rpc('admin_refund_queue')
  if (error) throw new Error(error.message)

  const items: RefundQueueItem[] = []
  for (const r of (data ?? []) as RefundQueueRow[]) {
    const amount = Number(r.rq_amount)
    let target: RefundTarget
    if (r.rq_kind === 'session' && r.rq_session_id) {
      target = { kind: 'session', sessionId: r.rq_session_id, amount }
    } else if (r.rq_kind === 'order' && r.rq_order_id) {
      target = { kind: 'order', orderId: r.rq_order_id, amount }
    } else continue

    items.push({
      key: r.rq_session_id ?? r.rq_order_id ?? r.rq_created_at,
      target,
      orderNo: r.rq_order_no === null ? null : Number(r.rq_order_no),
      customerName: r.rq_customer_name,
      phone: r.rq_phone,
      amount,
      paymentId: r.rq_payment_id,
      reason: r.rq_reason,
      refundError: r.rq_refund_error,
      attempts: r.rq_attempts ?? 0,
      createdAt: r.rq_created_at
    })
  }
  return items
}

/** Today's money (IST, the function's default). */
export async function loadMoneySummary(): Promise<MoneySummary> {
  const { data, error } = await supabase.rpc('admin_money_summary')
  if (error) throw new Error(error.message)

  const rows = (data ?? []) as MoneySummaryRow[]
  const row = (m: 'cod' | 'razorpay') => rows.find(r => r.ms_method === m)
  const cod = row('cod')
  const online = row('razorpay')

  return {
    onlineCollected: Number(online?.ms_collected ?? 0),
    codCollected: Number(cod?.ms_collected ?? 0),
    codToCollect: Number(cod?.ms_to_collect ?? 0),
    refunded: Number(cod?.ms_refunded ?? 0) + Number(online?.ms_refunded ?? 0)
  }
}

/**
 * Money collected between two dates (YYYY-MM-DD, IST). No dates = today.
 * Uses admin_collection_summary. If that function is not installed yet,
 * falls back to the older admin_money_summary so the dashboard still shows numbers.
 */
export async function loadCollection(from?: string, to?: string): Promise<CollectionSummary> {
  const args = from ? { p_from: from, p_to: to ?? from } : {}
  const fresh = await supabase.rpc('admin_collection_summary', args)

  if (!fresh.error) {
    const r = ((fresh.data ?? []) as CollectionRow[])[0]
    const online = Number(r?.col_online ?? 0)
    const cod = Number(r?.col_cod ?? 0)
    const refunded = Number(r?.col_refunded ?? 0)
    return {
      online,
      cod,
      total: online + cod,
      refunded,
      net: online + cod - refunded,
      payments: Number(r?.col_payments ?? 0),
      codPending: Number(r?.col_cod_pending ?? 0),
      codUnpaidDelivered: Number(r?.col_cod_unpaid_delivered ?? 0),
      codUnpaidOrders: Number(r?.col_cod_unpaid_orders ?? 0)
    }
  }

  const old = await supabase.rpc('admin_money_summary', args)
  if (old.error) throw new Error(fresh.error.message)

  const rows = (old.data ?? []) as MoneySummaryRow[]
  const find = (m: 'cod' | 'razorpay') => rows.find(r => r.ms_method === m)
  const online = Number(find('razorpay')?.ms_collected ?? 0)
  const cod = Number(find('cod')?.ms_collected ?? 0)
  const refunded = Number(find('cod')?.ms_refunded ?? 0) + Number(find('razorpay')?.ms_refunded ?? 0)

  return {
    online,
    cod,
    total: online + cod,
    refunded,
    net: online + cod - refunded,
    payments: Number(find('cod')?.ms_payments ?? 0) + Number(find('razorpay')?.ms_payments ?? 0),
    codPending: Number(find('cod')?.ms_to_collect ?? 0),
    codUnpaidDelivered: 0,
    codUnpaidOrders: 0
  }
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