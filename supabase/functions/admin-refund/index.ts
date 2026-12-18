import { serviceClient, requireAdmin } from '../_shared/clients.ts'
import { handle, HttpError, json } from '../_shared/http.ts'
import { refundOrder, refundSession } from '../_shared/payments.ts'
import { optStr, readBody, uuid } from '../_shared/validate.ts'

Deno.serve(handle(async req => {
  await requireAdmin(req)
  const b = await readBody(req)
  const hasOrder = b.order_id !== undefined && b.order_id !== null
  const hasSession = b.session_id !== undefined && b.session_id !== null
  if (hasOrder === hasSession) throw new HttpError(400, 'Send exactly one of order_id or session_id.')
  const note = optStr(b, 'note', 300)

  if (hasOrder) {
    const { refundId } = await refundOrder(uuid(b, 'order_id'), note)
    return json({ ok: true, refund_id: refundId })
  }

  const sessionId = uuid(b, 'session_id')
  const { data: s, error } = await serviceClient()
    .from('checkout_sessions').select('status, razorpay_payment_id, amount_paise').eq('id', sessionId).maybeSingle()
  if (error) {
    console.error('session lookup failed:', error.message)
    throw new HttpError(500, 'Something went wrong. Please try again.')
  }
  if (!s) throw new HttpError(404, 'Session not found.')
  if (s.status !== 'refund_needed' || !s.razorpay_payment_id) {
    throw new HttpError(400, 'This payment is not waiting for a refund.')
  }
  try {
    const refundId = await refundSession(sessionId, s.razorpay_payment_id as string, Number(s.amount_paise))
    return json({ ok: true, refund_id: refundId })
  } catch {
    throw new HttpError(502, 'Razorpay could not process the refund. It is still in the refund queue; try again shortly.')
  }
}))
