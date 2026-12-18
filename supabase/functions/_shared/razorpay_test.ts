import { assert, assertFalse } from 'jsr:@std/assert@1'
import { createHmac } from 'node:crypto'
import { verifyCheckoutSignature, verifyWebhookSignature } from './razorpay.ts'

const secret = 'test_secret'
const hmac = (m: string) => createHmac('sha256', secret).update(m).digest('hex')

Deno.test('checkout signature: valid', async () => {
  assert(await verifyCheckoutSignature('order_1', 'pay_1', hmac('order_1|pay_1'), secret))
})
Deno.test('checkout signature: tampered', async () => {
  assertFalse(await verifyCheckoutSignature('order_1', 'pay_2', hmac('order_1|pay_1'), secret))
  assertFalse(await verifyCheckoutSignature('order_1', 'pay_1', hmac('order_1|pay_1'), 'other'))
})
Deno.test('checkout signature: wrong length', async () => {
  assertFalse(await verifyCheckoutSignature('order_1', 'pay_1', 'abc', secret))
  assertFalse(await verifyCheckoutSignature('order_1', 'pay_1', '', secret))
  assertFalse(await verifyCheckoutSignature('order_1', 'pay_1', hmac('order_1|pay_1') + '00', secret))
})
Deno.test('webhook signature: valid', async () => {
  const body = '{"event":"payment.captured"}'
  assert(await verifyWebhookSignature(body, hmac(body), secret))
})
Deno.test('webhook signature: tampered body', async () => {
  const body = '{"event":"payment.captured"}'
  assertFalse(await verifyWebhookSignature(body + ' ', hmac(body), secret))
})
Deno.test('webhook signature: wrong length', async () => {
  assertFalse(await verifyWebhookSignature('{}', 'deadbeef', secret))
  assertFalse(await verifyWebhookSignature('{}', '', secret))
})
