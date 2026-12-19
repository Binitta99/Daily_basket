import { useEffect, useId, useRef, type ReactNode } from 'react'
import { XIcon } from './icons'

interface Props {
  open: boolean
  title: string
  subtitle?: string
  /** panel width: md (default, forms) or lg (order details) */
  size?: 'md' | 'lg'
  onClose: () => void
  children: ReactNode
}

// Slide-over panel built on the native <dialog>: focus is trapped, Escape closes it
// and the page behind is inert. Children decide their own scroll areas and footer.
export default function Drawer({ open, title, subtitle, size = 'md', onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  // Stop the page behind from scrolling while the panel is open
  useEffect(() => {
    if (!open) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [open])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={e => {
        e.preventDefault() // the parent decides (it may be busy saving)
        onClose()
      }}
      onClick={e => {
        if (e.target === ref.current) onClose() // click on the dimmed backdrop
      }}
      className={`drawer fixed inset-y-0 left-auto right-0 m-0 h-svh max-h-none w-full ${size === 'lg' ? 'max-w-xl' : 'max-w-md'} overflow-hidden bg-white p-0 text-ink shadow-2xl backdrop:bg-ink/40 backdrop:backdrop-blur-[2px]`}
    >
      <div className="flex h-full flex-col">
        <header className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <h2 id={titleId} className="text-xl font-bold tracking-tight">
              {title}
            </h2>
            {subtitle && <p className="mt-0.5 text-sm text-ink-soft">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-2 inline-flex size-10 shrink-0 items-center justify-center rounded-lg text-ink-soft transition-colors hover:bg-leaf-50 hover:text-ink"
          >
            <XIcon />
          </button>
        </header>

        <div className="flex min-h-0 flex-1 flex-col">{children}</div>
      </div>
    </dialog>
  )
}
