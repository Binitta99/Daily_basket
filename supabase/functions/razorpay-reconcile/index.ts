// Recovers a paid checkout when the browser never reached razorpay-verify and
// the webhook has not created the order. Razorpay is the source of truth.
import { requireUser } from '../_shared/clients.ts'
import { handle, HttpError, json } from '../_shared/http.ts'
import { finalizeAndFollowUp } from '../_shared/payments.ts'
import { fetchOrderPayments } from '../_shared/razorpay.ts'
import { readBody, uuid } from '../_shared/validate.ts'

Deno.serve(handle(async req => {
  const { user, client } = await requireUser(req)
  const sessionId = uuid(await readBody(req), 'session_id')

  const { data: session, error } = await client
    .from('checkout_sessions')
    .select('razorpay_order_id')
    .eq('id', sessionId)
    .eq('user_id', user.id)
    .maybeSingle()
  if (error) {
    console.error('session read failed:', error.message)
    throw new HttpError(500, 'Something went wrong. Please try again.')
  }
  if (!session?.razorpay_order_id) throw new HttpError(404, 'Payment session not found.')

  const orderId = session.razorpay_order_id as string
  const payments = await fetchOrderPayments(orderId)
  const paid = payments.find(p => p.status === 'captured')
  if (!paid) {
    // "authorized" means the money is held but not captured: see Razorpay capture settings
    console.log('not captured yet', orderId, payments.map(p => p.status).join(',') || 'no payments')
    return json({ status: 'pending' })
  }

  const r = await finalizeAndFollowUp({ razorpayOrderId: orderId, paymentId: paid.id, amountPaise: paid.amount })
  return json({ status: r.status, order_id: r.orderId, order_no: r.orderNo, reason: r.reason })
}))
