// The ONLY module that calls the payment RPCs. If an RPC signature changes,
// this is the only file to touch.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.45.4'
import { serviceClient } from './clients.ts'
import { HttpError } from './http.ts'
import { refundPayment } from './razorpay.ts'
import { notifyAdmins } from './push.ts'

const GENERIC = 'Something went wrong. Please try again.'

interface RpcError { message: string; code?: string }

/** `raise exception` (P0001) messages are user-facing; anything else is internal. */
function fail(error: RpcError, ctx: string, status = 400): never {
  if (error.code === 'P0001') throw new HttpError(status, error.message)
  console.error(`${ctx} failed:`, error.code, error.message)
  throw new HttpError(500, GENERIC)
}

const isTemporary = (e: RpcError) =>
  e.code === '40001' || e.code === '40P01' || /serializ|deadlock/i.test(e.message)

export interface FinalizeResult {
  status: 'completed' | 'refund_needed'
  orderId?: string
  orderNo?: number
  reason?: string
}

// ---- Checkout start (customer) ----------------------------------------------

export interface StartCheckoutArgs {
  source: 'cart' | 'buy_now'
  addressId: string
  deliverySlot: 'morning' | 'evening'
  deliveryDate: string
  notes?: string
  productId?: string
  qty?: number
  cartProductIds?: string[]
}

/** Runs with the USER client: the RPC uses auth.uid(). */
export async function startOnlineCheckout(
  client: SupabaseClient, a: StartCheckoutArgs,
): Promise<{ sessionId: string; amountPaise: number }> {
  const params: Record<string, unknown> = {
    p_address_id: a.addressId,
    p_delivery_slot: a.deliverySlot,
    p_delivery_date: a.deliveryDate,
  }
  if (a.notes !== undefined) params.p_notes = a.notes
  if (a.source === 'buy_now') {
    params.p_product_id = a.productId
    params.p_qty = a.qty
  } else if (a.cartProductIds !== undefined) {
    params.p_cart_product_ids = a.cartProductIds
  }
  const { data, error } = await client.rpc('start_online_checkout', params)
  if (error) fail(error, 'start_online_checkout')
  const row = (Array.isArray(data) ? data[0] : data) as
    { ret_session_id?: string; ret_amount_paise?: number | string } | null
  const amountPaise = Number(row?.ret_amount_paise)
  if (!row?.ret_session_id || !Number.isInteger(amountPaise) || amountPaise <= 0) {
    console.error('start_online_checkout returned an unexpected row', row)
    throw new HttpError(500, GENERIC)
  }
  return { sessionId: row.ret_session_id, amountPaise }
}

export async function attachRazorpayOrder(uid: string, sessionId: string, razorpayOrderId: string) {
  const { error } = await serviceClient().rpc('attach_razorpay_order', {
    p_uid: uid, p_session_id: sessionId, p_razorpay_order_id: razorpayOrderId,
  })
  if (error) throw new Error(`attach_razorpay_order: ${error.message}`)
}

/** Best effort: never throws. */
export async function cancelSessionQuietly(client: SupabaseClient, sessionId: string) {
  const { error } = await client.rpc('cancel_checkout_session', { p_session_id: sessionId })
  if (error) console.error('cancel_checkout_session failed:', error.message)
}

// ---- Finalising a payment ----------------------------------------------------

async function sessionIdFor(razorpayOrderId: string): Promise<string> {
  const { data, error } = await serviceClient()
    .from('checkout_sessions').select('id').eq('razorpay_order_id', razorpayOrderId).maybeSingle()
  if (error) {
    console.error('session lookup failed:', error.message)
    throw new HttpError(500, GENERIC)
  }
  if (!data) throw new HttpError(404, 'Unknown Razorpay order')
  return data.id as string
}

/**
 * Shared by razorpay-verify and razorpay-webhook. Idempotent: the RPC returns
 * the existing outcome when called again for the same payment.
 * Temporary DB errors surface as 503 so callers (and Razorpay) retry.
 */
export async function finalizeAndFollowUp(a: {
  razorpayOrderId: string
  paymentId: string
  amountPaise: number
}): Promise<FinalizeResult> {
  const db = serviceClient()
  const { data, error } = await db.rpc('finalize_checkout_session', {
    p_razorpay_order_id: a.razorpayOrderId,
    p_payment_id: a.paymentId,
    p_amount_paise: a.amountPaise,
  })
  if (error) {
    if (/unknown razorpay order/i.test(error.message)) throw new HttpError(404, 'Unknown Razorpay order')
    if (isTemporary(error)) {
      console.error('finalize_checkout_session temporary failure:', error.message)
      throw new HttpError(503, 'Confirming your payment, please retry.')
    }
    return fail(error, 'finalize_checkout_session')
  }

  const row = (Array.isArray(data) ? data[0] : data) as
    { ret_status?: string; ret_order_id?: string | null; ret_order_no?: number | string | null; ret_reason?: string | null } | null
  const status = row?.ret_status
  if (status !== 'completed' && status !== 'refund_needed') {
    console.error('finalize_checkout_session returned an unexpected row', row)
    throw new HttpError(500, GENERIC)
  }

  const result: FinalizeResult = {
    status,
    orderId: row?.ret_order_id ?? undefined,
    orderNo: row?.ret_order_no == null ? undefined : Number(row.ret_order_no),
    reason: row?.ret_reason ?? undefined,
  }

  const sessionId = await sessionIdFor(a.razorpayOrderId)
  if (status === 'refund_needed') {
    await autoRefundSession(sessionId, a.paymentId, a.amountPaise)
  } else {
    const { data: claimed, error: claimErr } = await db.rpc('claim_admin_notification', { p_session_id: sessionId })
    if (claimErr) console.error('claim_admin_notification failed:', claimErr.message)
    else if (claimed === true) {
      await notifyAdmins({
        title: 'New paid order',
        body: result.orderNo ? `Order #${result.orderNo} was paid online.` : 'A new order was paid online.',
        url: '/admin/orders',
      })
    }
  }
  return result
}

export async function recordSessionFailure(razorpayOrderId: string, reason: string) {
  const { error } = await serviceClient().rpc('record_session_failure', {
    p_razorpay_order_id: razorpayOrderId, p_reason: reason,
  })
  if (error) throw new Error(`record_session_failure: ${error.message}`)
}

// ---- Refunds -----------------------------------------------------------------

/** Refund a session that was paid but could not become an order. Throws on failure
 *  (after recording it on the session so the admin queue shows the error). */
export async function refundSession(sessionId: string, paymentId: string, amountPaise: number): Promise<string> {
  const db = serviceClient()
  let refundId: string
  try {
    refundId = await refundPayment({ paymentId, amountPaise, note: `Session ${sessionId}` })
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    console.error('Razorpay refund failed for session', sessionId, msg)
    await db.rpc('mark_session_refund_failed', { p_session_id: sessionId, p_error: msg })
    throw e
  }
  const { error } = await db.rpc('mark_session_refunded', {
    p_session_id: sessionId, p_refund_id: refundId,
  })
  if (error) {
    // The money is already refunded at Razorpay; the next attempt finds it and re-marks.
    console.error('mark_session_refunded failed:', error.message)
    throw new Error(error.message)
  }
  return refundId
}

/** Never throws; failures stay in the admin refund queue. */
export async function autoRefundSession(sessionId: string, paymentId: string, amountPaise: number) {
  try {
    await refundSession(sessionId, paymentId, amountPaise)
  } catch (e) {
    console.error('autoRefundSession failed:', e instanceof Error ? e.message : e)
  }
}

/** Razorpay first, then the ledger. Used by cancel-paid-order and admin-refund. */
export async function refundOrder(orderId: string, note?: string): Promise<{ refundId: string; amountPaise: number }> {
  const db = serviceClient()
  const { data: order, error } = await db
    .from('orders')
    .select('id, total, payment_method, payment_status, razorpay_payment_id')
    .eq('id', orderId).maybeSingle()
  if (error) {
    console.error('order lookup failed:', error.message)
    throw new HttpError(500, GENERIC)
  }
  if (!order) throw new HttpError(404, 'Order not found.')
  if (order.payment_method !== 'razorpay') throw new HttpError(400, 'Use the COD refund for this order.')
  if (order.payment_status !== 'paid' || !order.razorpay_payment_id) {
    throw new HttpError(400, 'This order has no paid online payment to refund.')
  }

  const amountPaise = Math.round(Number(order.total) * 100)
  const refundId = await refundPayment({
    paymentId: order.razorpay_payment_id as string, amountPaise, note,
  })
  const { error: recErr } = await db.rpc('record_order_refund', {
    p_order_id: orderId, p_refund_id: refundId, p_note: note ?? null,
  })
  if (recErr) {
    console.error('record_order_refund failed:', recErr.message)
    throw new HttpError(500, GENERIC)
  }
  return { refundId, amountPaise }
}

// ---- Customer cancel ---------------------------------------------------------

/** `uid` must come from the verified JWT only. */
export async function customerCancelOrder(uid: string, orderId: string, reason: string): Promise<boolean> {
  const { data, error } = await serviceClient().rpc('customer_cancel_order', {
    p_uid: uid, p_order_id: orderId, p_reason: reason,
  })
  if (error) {
    if (error.code === 'P0001') throw new HttpError(/already|cannot|can't/i.test(error.message) ? 409 : 400, error.message)
    return fail(error, 'customer_cancel_order')
  }
  const row = (Array.isArray(data) ? data[0] : data) as { ret_needs_refund?: boolean } | null
  return row?.ret_needs_refund === true
}
