import { requireUser } from '../_shared/clients.ts'
import { handle, json } from '../_shared/http.ts'
import { customerCancelOrder, refundOrder } from '../_shared/payments.ts'
import { optStr, readBody, uuid } from '../_shared/validate.ts'

Deno.serve(handle(async req => {
  const { user } = await requireUser(req)
  const b = await readBody(req)
  const orderId = uuid(b, 'order_id')
  const reason = optStr(b, 'reason', 300) ?? 'Cancelled by customer'

  // uid comes only from the verified JWT. Safe to call again for a cancelled, unrefunded order.
  const needsRefund = await customerCancelOrder(user.id, orderId, reason)
  if (!needsRefund) return json({ cancelled: true, refund: { needed: false, started: false } })

  try {
    const { amountPaise } = await refundOrder(orderId, reason)
    return json({ cancelled: true, refund: { needed: true, started: true, amount_paise: amountPaise } })
  } catch (e) {
    // Order is already cancelled; the admin refund queue picks it up.
    console.error('refund after cancel failed:', e instanceof Error ? e.message : e)
    return json({ cancelled: true, refund: { needed: true, started: false } })
  }
}))
