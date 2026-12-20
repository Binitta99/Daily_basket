// Sends a push notification to every admin phone/browser when a product runs low.
// Called by a Supabase Database Webhook on INSERT into low_stock_alerts
// (see docs/LOW_STOCK_SETUP.md). The webhook sends a secret header so nobody
// else can trigger it.
import { handle, HttpError, json } from '../_shared/http.ts'
import { notifyAdmins } from '../_shared/push.ts'

interface WebhookBody {
  type?: string
  record?: { product_name?: string; stock?: number }
}

Deno.serve(handle(async req => {
  const secret = Deno.env.get('LOW_STOCK_WEBHOOK_SECRET')
  if (!secret || req.headers.get('x-webhook-secret') !== secret) {
    throw new HttpError(401, 'Unauthorized')
  }

  let body: WebhookBody
  try { body = await req.json() as WebhookBody } catch { throw new HttpError(400, 'Invalid payload') }
  if (body.type !== 'INSERT' || !body.record?.product_name) return json({ ok: true })

  const { product_name, stock } = body.record
  await notifyAdmins({
    title: `Low stock: ${product_name}`,
    body: stock === 0 ? 'Out of stock now.' : `Only ${stock} left.`,
    url: '/admin/products',
  })
  return json({ ok: true })
}))
