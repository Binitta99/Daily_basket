import { cn } from '../../lib/cn'

interface Props {
  src: string | null
  name: string
  className?: string
}

/** Product photo, or a green initial tile when there is no photo. */
export default function ProductThumb({ src, name, className = 'size-12' }: Props) {
  if (src) {
    return (
      <img
        src={src}
        alt=""
        loading="lazy"
        className={cn('shrink-0 rounded-xl bg-leaf-50 object-cover ring-1 ring-line', className)}
      />
    )
  }

  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex shrink-0 items-center justify-center rounded-xl bg-leaf-100 font-bold text-leaf-700 ring-1 ring-line',
        className
      )}
    >
      {name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  )
}
