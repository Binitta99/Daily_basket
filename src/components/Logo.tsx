import { cn } from '../lib/cn'

interface LogoProps {
  /** "dark" is for the green panel, "light" is for white backgrounds. */
  tone?: 'dark' | 'light'
  className?: string
  /** Hide the wordmark and show just the basket. */
  markOnly?: boolean
}

export function LogoMark({ tone = 'light', className }: Pick<LogoProps, 'tone' | 'className'>) {
  const bg = tone === 'dark' ? '#ffc933' : '#15803d'
  const ink = tone === 'dark' ? '#0b3d24' : '#ffffff'
  const slot = tone === 'dark' ? '#ffc933' : '#15803d'
  return (
    <svg viewBox="0 0 512 512" className={className} aria-hidden="true" focusable="false">
      <rect width="512" height="512" rx="116" fill={bg} />
      <path d="M176 232 L232 136 M336 232 L280 136" stroke={ink} strokeWidth="24" strokeLinecap="round" />
      <path d="M112 232 H400 L368 376 H144 Z" fill={ink} stroke={ink} strokeWidth="24" strokeLinejoin="round" />
      <path d="M208 272 V336 M256 272 V336 M304 272 V336" stroke={slot} strokeWidth="20" strokeLinecap="round" />
    </svg>
  )
}

export function Logo({ tone = 'light', className, markOnly }: LogoProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2.5',
        tone === 'dark' ? 'text-white' : 'text-ink',
        className,
      )}
    >
      <LogoMark tone={tone} className="size-9" />
      {markOnly ? <span className="sr-only">DailyBasket</span> : (
        <span className="text-[21px] font-bold tracking-[-0.02em]">DailyBasket</span>
      )}
    </span>
  )
}
