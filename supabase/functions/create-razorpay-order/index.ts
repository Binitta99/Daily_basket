import { requireUser } from '../_shared/clients.ts'
import { env } from '../_shared/env.ts'
import { handle, HttpError, json } from '../_shared/http.ts'
import { attachRazorpayOrder, cancelSessionQuietly, startOnlineCheckout, type StartCheckoutArgs } from '../_shared/payments.ts'
import { createOrder } from '../_shared/razorpay.ts'
import { dateStr, oneOf, optStr, posInt, readBody, uuid, uuidList } from '../_shared/validate.ts'

Deno.serve(handle(async req => {
  const { user, client } = await requireUser(req)
  const b = await readBody(req)

  const source = oneOf(b, 'source', ['cart', 'buy_now'] as const)
  const args: StartCheckoutArgs = {
    source,
    addressId: uuid(b, 'address_id'),
    deliverySlot: oneOf(b, 'delivery_slot', ['morning', 'evening'] as const),
    deliveryDate: dateStr(b, 'delivery_date'),
    notes: optStr(b, 'notes', 500),
  }
  if (source === 'buy_now') {
    if (b.cart_product_ids !== undefined) throw new HttpError(400, 'Invalid cart_product_ids')
    args.productId = uuid(b, 'product_id')
    args.qty = posInt(b, 'qty')
  } else {
    if (b.product_id !== undefined || b.qty !== undefined) throw new HttpError(400, 'Invalid request')
    if (b.cart_product_ids !== undefined) args.cartProductIds = uuidList(b, 'cart_product_ids')
  }

  // Amount is computed by the database from current prices.
  const { sessionId, amountPaise } = await startOnlineCheckout(client, args)

  try {
    const order = await createOrder({
      amountPaise,
      receipt: sessionId,
      notes: { session_id: sessionId, user_id: user.id },
    })
    await attachRazorpayOrder(user.id, sessionId, order.id)
    return json({
      session_id: sessionId,
      razorpay_order_id: order.id,
      amount_paise: amountPaise,
      key_id: env.razorpayKeyId,
    })
  } catch (e) {
    console.error('create-razorpay-order failed:', e instanceof Error ? e.message : e)
    await cancelSessionQuietly(client, sessionId)
    throw new HttpError(502, 'Could not start the payment. Please try again.')
  }
}))
