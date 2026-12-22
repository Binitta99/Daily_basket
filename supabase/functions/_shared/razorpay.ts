// Small Razorpay REST wrapper (Basic auth) plus signature verification.
import { env } from './env.ts'

const BASE = 'https://api.razorpay.com/v1'

export class RazorpayError extends Error {
  constructor(public status: number, message: string) {
    super(message)
    this.name = 'RazorpayError'
  }
}

export interface RazorpayPayment {
  id: string
  order_id: string | null
  status: string
  amount: number
}

async function call<T>(path: string, init?: { method: 'POST'; body: unknown }): Promise<T> {
  const auth = btoa(`${env.razorpayKeyId}:${env.razorpayKeySecret}`)
  const res = await fetch(`${BASE}${path}`, {
    method: init?.method ?? 'GET',
    headers: {
      Authorization: `Basic ${auth}`,
      ...(init ? { 'Content-Type': 'application/json' } : {}),
    },
    body: init ? JSON.stringify(init.body) : undefined,
  })
  const text = await res.text()
  let data: unknown = null
  try { data = text ? JSON.parse(text) : null } catch { /* non-JSON body */ }
  if (!res.ok) {
    const err = (data as { error?: { description?: string } } | null)?.error
    throw new RazorpayError(res.status, err?.description ?? `Razorpay HTTP ${res.status}`)
  }
  return data as T
}

export async function createOrder(args: {
  amountPaise: number
  receipt: string
  notes: Record<string, string>
}): Promise<{ id: string }> {
  return call<{ id: string }>('/orders', {
    method: 'POST',
    body: {
      amount: args.amountPaise,
      currency: 'INR',
      receipt: args.receipt,
      notes: args.notes,
    },
  })
}

export const fetchPayment = (paymentId: string) =>
  call<RazorpayPayment>(`/payments/${encodeURIComponent(paymentId)}`)

/** Every payment attempt Razorpay has for one of its orders. */
export const fetchOrderPayments = async (orderId: string) =>
  (await call<{ items?: RazorpayPayment[] }>(`/orders/${encodeURIComponent(orderId)}/payments`)).items ?? []

interface RefundList { items?: Array<{ id: string; status?: string }> }

/** Idempotent: returns the existing refund id if the payment already has one. */
export async function refundPayment(args: {
  paymentId: string
  amountPaise: number
  note?: string
}): Promise<string> {
  const pid = encodeURIComponent(args.paymentId)
  const existing = async () =>
    (await call<RefundList>(`/payments/${pid}/refunds`)).items?.find(r => r.status !== 'failed')?.id

  const found = await existing()
  if (found) return found

  try {
    const refund = await call<{ id: string }>(`/payments/${pid}/refund`, {
      method: 'POST',
      body: {
        amount: args.amountPaise,
        speed: 'normal',
        ...(args.note ? { notes: { note: args.note.slice(0, 250) } } : {}),
      },
    })
    return refund.id
  } catch (e) {
    // A concurrent caller may have just created it: re-check before failing.
    const raced = await existing().catch(() => undefined)
    if (raced) return raced
    throw e
  }
}

// ---- Signatures (WebCrypto, constant-time compare) --------------------------

const enc = new TextEncoder()

async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  )
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(message)))
  return Array.from(sig, b => b.toString(16).padStart(2, '0')).join('')
}

/** Compares every byte even on mismatch; a length difference also fails. */
function timingSafeEqual(a: string, b: string): boolean {
  const x = enc.encode(a)
  const y = enc.encode(b)
  let diff = x.length ^ y.length
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ (y[i % Math.max(y.length, 1)] ?? 0)
  return diff === 0
}

export async function verifyCheckoutSignature(
  orderId: string, paymentId: string, signature: string, secret: string,
): Promise<boolean> {
  return timingSafeEqual(await hmacHex(secret, `${orderId}|${paymentId}`), signature)
}

export async function verifyWebhookSignature(
  rawBody: string, signature: string, secret: string,
): Promise<boolean> {
  return timingSafeEqual(await hmacHex(secret, rawBody), signature)
}
