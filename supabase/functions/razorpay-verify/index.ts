import { requireUser } from '../_shared/clients.ts'
import { env } from '../_shared/env.ts'
import { handle, HttpError, json } from '../_shared/http.ts'
import { finalizeAndFollowUp } from '../_shared/payments.ts'
import { fetchPayment, verifyCheckoutSignature } from '../_shared/razorpay.ts'
import { readBody, str, uuid } from '../_shared/validate.ts'

Deno.serve(handle(async req => {
  const { client } = await requireUser(req)
  const b = await readBody(req)
  const sessionId = uuid(b, 'session_id')
  const orderId = str(b, 'razorpay_order_id', 100)
  const paymentId = str(b, 'razorpay_payment_id', 100)
  const signature = str(b, 'razorpay_signature', 200)

  // RLS: only the owner can read their session.
  const { data: session, error } = await client
    .from('checkout_sessions').select('id, razorpay_order_id').eq('id', sessionId).maybeSingle()
  if (error) {
    console.error('session read failed:', error.message)
    throw new HttpError(500, 'Something went wrong. Please try again.')
  }
  if (!session || session.razorpay_order_id !== orderId) throw new HttpError(404, 'Payment session not found.')

  if (!(await verifyCheckoutSignature(orderId, paymentId, signature, env.razorpayKeySecret))) {
    throw new HttpError(400, 'Payment verification failed.')
  }

  let payment
  try {
    payment = await fetchPayment(paymentId)
  } catch (e) {
    console.error('fetchPayment failed:', e instanceof Error ? e.message : e)
    throw new HttpError(502, 'Could not confirm the payment yet. Please try again.')
  }
  if (payment.order_id !== orderId) throw new HttpError(400, 'Payment verification failed.')
  if (payment.status !== 'captured') return json({ status: 'pending' }) // webhook finishes it

  const r = await finalizeAndFollowUp({ razorpayOrderId: orderId, paymentId, amountPaise: payment.amount })
  return json({ status: r.status, order_id: r.orderId, order_no: r.orderNo, reason: r.reason })
}))
