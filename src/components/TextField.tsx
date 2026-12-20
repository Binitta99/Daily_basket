import { useId, type ComponentProps, type ReactNode } from 'react'
import { cn } from '../lib/cn'
import { AlertIcon } from './icons'

export interface TextFieldProps extends ComponentProps<'input'> {
  label: string
  error?: string
  hint?: string
  /** Icon shown inside the left edge of the input. */
  leading?: ReactNode
  /** Content pinned inside the right edge of the input, such as a show/hide button. */
  trailing?: ReactNode
  /** Rendered below the input, before the error or hint. */
  footer?: ReactNode
}

export function TextField({
  label,
  error,
  hint,
  leading,
  trailing,
  footer,
  className,
  ...inputProps
}: TextFieldProps) {
  const uid = useId()
  const id = inputProps.id ?? uid
  const messageId = `${id}-message`
  const describedBy = error || hint ? messageId : undefined

  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-[15px] font-semibold text-ink">
        {label}
      </label>
      <div className="relative">
        <input
          {...inputProps}
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            'peer h-12 w-full rounded-xl border bg-white px-4 text-base text-ink outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-ink-soft/60',
            error
              ? 'border-tomato-700 focus:ring-4 focus:ring-tomato-700/15'
              : 'border-field hover:border-ink-soft focus:border-leaf-600 focus:ring-4 focus:ring-leaf-600/20',
            trailing ? 'pr-14' : undefined,
            leading ? 'pl-11' : undefined,
          )}
        />
        {leading && (
          <span className="pointer-events-none absolute inset-y-0 left-0 grid w-11 place-items-center text-ink-soft transition-colors peer-focus:text-leaf-600">
            {leading}
          </span>
        )}
        {trailing && <div className="absolute inset-y-0 right-0.5 flex items-center">{trailing}</div>}
      </div>
      {footer}
      {error ? (
        <p id={messageId} className="mt-1.5 flex items-start gap-1.5 text-sm text-tomato-700">
          <AlertIcon className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </p>
      ) : hint ? (
        <p id={messageId} className="mt-1.5 text-sm text-ink-soft">
          {hint}
        </p>
      ) : null}
    </div>
  )
}
