import type {
  RazorpayConstructor,
  RazorpayFailedEvent,
  RazorpayInstance,
  RazorpaySuccessResponse
} from '../types/payments'

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor
  }
}

const SCRIPT_SRC = 'https://checkout.razorpay.com/v1/checkout.js'

let loading: Promise<RazorpayConstructor> | null = null

// Loads checkout.js once. Everyone shares the same promise; after a failure the
// next call tries again. Nothing is requested until this is first called.
export function loadRazorpay(): Promise<RazorpayConstructor> {
  if (window.Razorpay) return Promise.resolve(window.Razorpay)
  if (loading) return loading

  loading = new Promise<RazorpayConstructor>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = SCRIPT_SRC
    script.async = true
    script.onload = () => {
      if (window.Razorpay) resolve(window.Razorpay)
      else fail(script, reject)
    }
    script.onerror = () => fail(script, reject)
    document.head.appendChild(script)
  })

  return loading
}

function fail(script: HTMLScriptElement, reject: (e: Error) => void) {
  script.remove()
  loading = null // allow a retry
  reject(new Error('Could not load the payment window.'))
}

export interface RazorpayCheckoutArgs {
  keyId: string
  razorpayOrderId: string
  amountPaise: number
  prefill?: { name?: string; contact?: string; email?: string }
  onSuccess: (response: RazorpaySuccessResponse) => void
  /** Reason text from Razorpay. The modal stays open so the customer can retry. */
  onFailed: (reason: string) => void
  /** Customer closed the modal without paying. */
  onDismiss: () => void
}

// Opens the Razorpay modal and returns a handle to close it again.
export async function openRazorpayCheckout(
  args: RazorpayCheckoutArgs
): Promise<RazorpayInstance> {
  const Razorpay = await loadRazorpay()

  const rzp = new Razorpay({
    key: args.keyId,
    amount: args.amountPaise,
    currency: 'INR',
    order_id: args.razorpayOrderId,
    name: 'Daily Basket',
    prefill: args.prefill,
    theme: { color: '#15803d' },
    handler: args.onSuccess,
    modal: { ondismiss: args.onDismiss, confirm_close: true }
  })

  rzp.on('payment.failed', (e: RazorpayFailedEvent) =>
    args.onFailed(e.error.description || e.error.reason || 'Payment failed.')
  )

  rzp.open()
  return rzp
}
