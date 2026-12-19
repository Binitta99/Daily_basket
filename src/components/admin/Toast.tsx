import { useEffect } from 'react'
import { AlertTriangleIcon, CheckCircleIcon, XIcon } from './icons'

export interface ToastMessage {
  id: number
  text: string
  tone: 'success' | 'error'
}

interface Props {
  toast: ToastMessage
  onClose: () => void
}

/** Short-lived confirmation shown at the bottom of the screen. */
export default function Toast({ toast, onClose }: Props) {
  useEffect(() => {
    const t = window.setTimeout(onClose, toast.tone === 'error' ? 6000 : 3500)
    return () => window.clearTimeout(t)
  }, [toast.id, toast.tone, onClose])

  const ok = toast.tone === 'success'

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-5 z-50 flex justify-center px-4">
      <div
        role={ok ? 'status' : 'alert'}
        className="toast-in pointer-events-auto flex max-w-md items-center gap-3 rounded-xl bg-forest-900 py-3 pl-4 pr-2 text-sm font-semibold text-white shadow-xl shadow-black/20"
      >
        {ok ? (
          <CheckCircleIcon className="size-5 shrink-0 text-yolk-400" />
        ) : (
          <AlertTriangleIcon className="size-5 shrink-0 text-yolk-400" />
        )}
        <span className="min-w-0 flex-1">{toast.text}</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Dismiss"
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-white/70 transition-colors hover:bg-white/10 hover:text-white"
        >
          <XIcon className="size-4" />
        </button>
      </div>
    </div>
  )
}
