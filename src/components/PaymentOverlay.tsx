import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { PAY_TEXT } from '../lib/Payments'

export type PayPhase = 'waiting' | 'confirming' | 'refund'

interface Props {
  phase: PayPhase
  /** Razorpay window is open right now (so we must not steal focus) */
  modalOpen: boolean
  /** failure reason from the last attempt */
  reason?: string
  /** message shown in the 'refund' phase */
  message?: string
  cancelling?: boolean
  cancelError?: string
  onReopen: () => void
  onCancel: () => void
}

// Full-screen status while an online payment is in progress.
// Not a native modal <dialog>: that would sit above Razorpay's own window.
export default function PaymentOverlay({
  phase,
  modalOpen,
  reason,
  message,
  cancelling,
  cancelError,
  onReopen,
  onCancel
}: Props) {
  const box = useRef<HTMLDivElement>(null)
  const action = useRef<HTMLButtonElement>(null)

  // Move focus into the overlay whenever it is ours to have
  useEffect(() => {
    if (modalOpen) return
    if (phase === 'waiting') action.current?.focus()
    else box.current?.focus()
  }, [phase, modalOpen])

  const title =
    phase === 'waiting' ? PAY_TEXT.waitingTitle
    : phase === 'confirming' ? PAY_TEXT.confirmingTitle
    : PAY_TEXT.notPlacedTitle

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4">
      <div
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pay-title"
        className="w-full max-w-sm space-y-3 rounded-2xl bg-white p-5 text-center outline-none"
      >
        {phase !== 'refund' && (
          <div
            aria-hidden="true"
            className="mx-auto size-8 animate-spin rounded-full border-4 border-leaf-100 border-t-leaf-600"
          />
        )}

        <h2 id="pay-title" className="text-lg font-bold">{title}</h2>

        <div role="status" className="space-y-2 text-sm">
          {phase === 'waiting' && <p>{PAY_TEXT.waitingBody}</p>}
          {phase === 'confirming' && <p>{PAY_TEXT.confirmingBody}</p>}
          {phase === 'refund' && <p>{message}</p>}
          {reason && phase === 'waiting' && (
            <p className="text-tomato-700">{PAY_TEXT.failedPrefix}{reason}</p>
          )}
          {cancelError && <p className="text-tomato-700">{cancelError}</p>}
        </div>

        {phase === 'waiting' && (
          <div className="flex flex-col gap-2 pt-1">
            {!modalOpen && (
              <button ref={action} type="button" onClick={onReopen} className="btn-primary">
                {PAY_TEXT.reopen}
              </button>
            )}
            <button
              type="button"
              onClick={onCancel}
              disabled={cancelling}
              className="h-12 rounded-xl border border-field font-semibold disabled:opacity-60"
            >
              {cancelling ? PAY_TEXT.cancelling : PAY_TEXT.cancel}
            </button>
          </div>
        )}

        {phase === 'refund' && (
          <Link to="/orders" replace className="btn-primary">
            {PAY_TEXT.viewOrders}
          </Link>
        )}
      </div>
    </div>
  )
}
