import { env } from '../_shared/env.ts'
import { handle, HttpError, json } from '../_shared/http.ts'
import { finalizeAndFollowUp, recordSessionFailure } from '../_shared/payments.ts'
import { verifyWebhookSignature } from '../_shared/razorpay.ts'

interface PaymentEntity { id?: string; order_id?: string; amount?: number; error_description?: string }
interface WebhookEvent { event?: string; payload?: { payment?: { entity?: PaymentEntity } } }

Deno.serve(handle(async req => {
  const raw = await req.text() // signature is over the raw body
  const sig = req.headers.get('x-razorpay-signature') ?? ''
  if (!sig || !(await verifyWebhookSignature(raw, sig, env.razorpayWebhookSecret))) {
    throw new HttpError(401, 'Invalid signature')
  }

  let evt: WebhookEvent
  try { evt = JSON.parse(raw) as WebhookEvent } catch { throw new HttpError(400, 'Invalid payload') }
  const p = evt.payload?.payment?.entity
  if (!p?.id || !p.order_id) return json({ ok: true }) // nothing we can act on

  try {
    if (evt.event === 'payment.captured' || evt.event === 'order.paid') {
      if (typeof p.amount !== 'number') throw new HttpError(400, 'Invalid payload')
      await finalizeAndFollowUp({ razorpayOrderId: p.order_id, paymentId: p.id, amountPaise: p.amount })
    } else if (evt.event === 'payment.failed') {
      await recordSessionFailure(p.order_id, p.error_description ?? 'Payment failed')
    }
  } catch (e) {
    if (e instanceof HttpError && e.status === 404) {
      console.error('Webhook for unknown Razorpay order', p.order_id) // not ours: ack
      return json({ ok: true })
    }
    throw e // temporary failure: 5xx so Razorpay retries
  }
  return json({ ok: true })
}))
