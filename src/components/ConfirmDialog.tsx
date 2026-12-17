import { useEffect, useRef } from 'react'

interface Props {
  open: boolean
  title: string
  message: string
  confirmLabel: string
  cancelLabel?: string
  danger?: boolean
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
}

// Native <dialog>: focus is trapped, Escape closes it, the page behind is inert.
export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel = 'Keep it',
  danger,
  busy,
  onConfirm,
  onCancel
}: Props) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      aria-labelledby="confirm-title"
      onCancel={e => {
        e.preventDefault() // let the parent decide (and block it while busy)
        if (!busy) onCancel()
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl p-5 backdrop:bg-black/50"
    >
      <h2 id="confirm-title" className="text-lg font-bold">{title}</h2>
      <p className="mt-2 text-sm">{message}</p>

      <div className="mt-4 flex gap-2">
        <button
          type="button"
          autoFocus
          onClick={onCancel}
          disabled={busy}
          className="h-12 flex-1 rounded-xl border border-field font-semibold"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={busy}
          className={`h-12 flex-1 rounded-xl font-bold text-white disabled:opacity-60 ${
            danger ? 'bg-tomato-600' : 'bg-leaf-600'
          }`}
        >
          {busy ? 'Please wait…' : confirmLabel}
        </button>
      </div>
    </dialog>
  )
}
