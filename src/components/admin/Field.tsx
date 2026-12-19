import type { ReactNode } from 'react'

interface Props {
  label: string
  hint?: string
  optional?: boolean
  className?: string
  children: ReactNode
}

/** A labelled form control. The label wraps the control, so no ids are needed. */
export default function Field({ label, hint, optional, className, children }: Props) {
  return (
    <label className={`block ${className ?? ''}`}>
      <span className="mb-1.5 flex items-baseline justify-between text-sm font-semibold text-ink">
        {label}
        {optional && <span className="text-xs font-medium text-ink-soft">Optional</span>}
      </span>
      {children}
      {hint && <span className="mt-1.5 block text-xs text-ink-soft">{hint}</span>}
    </label>
  )
}
