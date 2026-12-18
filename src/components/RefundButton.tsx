import { useState } from 'react'
import ConfirmDialog from './ConfirmDialog'
import { ADMIN_PAY_TEXT } from '../lib/Payments'
import { useRefund } from '../lib/useRefund'
import type { RefundTarget } from '../types/payments'

interface Props {
  target: RefundTarget
  /** false once the payment is no longer refundable (status is not `paid`) */
  eligible?: boolean
  /** "Retry refund" in the queue, "Refund" on an order */
  label?: string
  /** called after Razorpay accepted the refund, so the caller can refetch */
  onRefunded?: (target: RefundTarget) => void
}

// Refund for online (Razorpay) money. COD refunds keep their own ledger flow
// in the order's payment panel.
export default function RefundButton({
  target,
  eligible = true,
  label = ADMIN_PAY_TEXT.refund,
  onRefunded
}: Props) {
  const [open, setOpen] = useState(false)
  const { refund, busy, error, refunded } = useRefund(onRefunded)

  async function confirm() {
    const ok = await refund(target)
    setOpen(false)
    return ok
  }

  return (
    <div className="space-y-1">
      {refunded !== null ? (
        <p role="status" className="text-sm font-semibold text-leaf-700">
          {ADMIN_PAY_TEXT.refunded(refunded)}
        </p>
      ) : (
        eligible && (
          <button
            type="button"
            disabled={busy}
            onClick={() => setOpen(true)}
            className="btn-primary !w-auto px-4 !bg-tomato-600"
          >
            {busy ? ADMIN_PAY_TEXT.refunding : label}
          </button>
        )
      )}

      {error && (
        <p role="alert" className="text-sm text-tomato-700">{error}</p>
      )}

      <ConfirmDialog
        open={open}
        title={ADMIN_PAY_TEXT.confirmTitle}
        message={ADMIN_PAY_TEXT.confirmText(target.amount)}
        confirmLabel={ADMIN_PAY_TEXT.confirmLabel}
        cancelLabel="Cancel"
        danger
        busy={busy}
        onConfirm={() => void confirm()}
        onCancel={() => setOpen(false)}
      />
    </div>
  )
}
