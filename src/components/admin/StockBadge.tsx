import { LOW_STOCK_THRESHOLD } from './shared'

/** Colour-coded stock level: green in stock, amber low, red out. */
export default function StockBadge({ stock }: { stock: number }) {
  const out = stock <= 0
  const low = !out && stock <= LOW_STOCK_THRESHOLD

  const tone = out
    ? 'bg-tomato-600/10 text-tomato-700'
    : low
      ? 'bg-amber-100 text-amber-800'
      : 'bg-leaf-600/10 text-leaf-700'

  const dot = out ? 'bg-tomato-600' : low ? 'bg-amber-500' : 'bg-leaf-600'

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${tone}`}
    >
      <span className={`size-1.5 rounded-full ${dot}`} aria-hidden="true" />
      {out ? 'Out of stock' : low ? `Low · ${stock} left` : `${stock} in stock`}
    </span>
  )
}
