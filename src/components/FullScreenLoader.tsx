import { LogoMark } from './Logo'

export function FullScreenLoader() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="grid min-h-svh place-items-center bg-forest-900"
    >
      <LogoMark tone="dark" className="size-16 animate-pulse" />
      <span className="sr-only">Loading DailyBasket</span>
    </div>
  )
}
