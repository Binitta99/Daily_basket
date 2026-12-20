import { useEffect, useId, useRef, useState } from 'react'

interface Props {
  open: boolean
  orderLabel: string
  busy?: boolean
  error?: string
  onSubmit: (reason: string) => void
  onClose: () => void
}

const MAX = 300

// Asks the customer why they want to cancel a confirmed order.
// Native <dialog>: focus is trapped, Escape closes it, the page behind is inert.
// The parent gives it a `key` per order, so the text starts empty each time.
export default function CancelRequestDialog({ open, orderLabel, busy, error, onSubmit, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const [reason, setReason] = useState('')
  const fieldId = useId()

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  const trimmed = reason.trim()
  const tooShort = trimmed.length < 3

  return (
    <dialog
      ref={ref}
      aria-labelledby={`${fieldId}-title`}
      onCancel={e => {
        e.preventDefault()
        if (!busy) onClose()
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl p-5 backdrop:bg-black/50"
    >
      <h2 id={`${fieldId}-title`} className="text-lg font-bold">
        Request cancellation {orderLabel}
      </h2>
      <p className="mt-2 text-sm">
        Your order is already confirmed, so the shop has to approve the cancellation. We will show
        the decision here on this page.
      </p>

      <label htmlFor={fieldId} className="mt-4 block text-sm font-semibold">
        Why do you want to cancel?
      </label>
      <textarea
        id={fieldId}
        value={reason}
        maxLength={MAX}
        rows={3}
        disabled={busy}
        onChange={e => setReason(e.target.value)}
        placeholder="For example: ordered by mistake"
        className="mt-1 w-full rounded-xl border border-field bg-white px-3 py-2 text-[15px] outline-none focus:border-leaf-600 focus:ring-4 focus:ring-leaf-600/20"
      />
      <p className="text-right text-xs text-ink-soft">{reason.length}/{MAX}</p>

      {error && (
        <p role="alert" className="mt-2 text-sm font-semibold text-tomato-700">
          {error}
        </p>
      )}

      <div className="mt-4 flex gap-2">
        <button
          type="button"
          autoFocus
          onClick={onClose}
          disabled={busy}
          className="h-12 flex-1 rounded-xl border border-field font-semibold"
        >
          Keep order
        </button>
        <button
          type="button"
          onClick={() => onSubmit(trimmed)}
          disabled={busy || tooShort}
          className="h-12 flex-1 rounded-xl bg-tomato-600 font-bold text-white disabled:opacity-60"
        >
          {busy ? 'Sending…' : 'Send request'}
        </button>
      </div>
    </dialog>
  )
}
