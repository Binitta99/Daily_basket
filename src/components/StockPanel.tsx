import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { cn } from '../lib/cn'
import type { Product } from '../types'
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  BoxIcon,
  CheckCircleIcon,
  ChevronRightIcon,
  MinusIcon,
  PlusIcon,
  SearchIcon,
  SpinnerIcon
} from './admin/icons'
import ProductThumb from './admin/ProductThumb'
import StockBadge from './admin/StockBadge'
import { controlClass } from './admin/shared'

interface Movement {
  id: string
  change: number
  stock_after: number
  reason: string
  created_at: string
}

type Mode = 'add' | 'reduce'

const QUICK_AMOUNTS = [1, 5, 10, 25]

function reasonLabel(reason: string) {
  const text = reason.replace(/_/g, ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

function formatWhen(iso: string) {
  return new Date(iso).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit'
  })
}

// Admin tool (shown in a slide-over): pick a product, add or reduce its stock,
// and see its recent history.
export default function StockPanel({ onChanged }: { onChanged: () => void }) {
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<Product | null>(null)
  const [history, setHistory] = useState<Movement[]>([])
  const [mode, setMode] = useState<Mode>('add')
  const [amount, setAmount] = useState('')
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' } | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    async function load() {
      const { data, error } = await supabase.from('products').select('*').order('name')
      if (error) setNotice({ text: 'Could not load products.', tone: 'error' })
      setProducts((data ?? []) as Product[])
      setLoading(false)
    }
    void load()
  }, [])

  // Load the last 10 changes for one product
  const loadHistory = useCallback(async (productId: string) => {
    const { data } = await supabase
      .from('stock_movements')
      .select('id, change, stock_after, reason, created_at')
      .eq('product_id', productId)
      .order('created_at', { ascending: false })
      .limit(10)
    setHistory((data ?? []) as Movement[])
  }, [])

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    return products.filter(p => p.name.toLowerCase().includes(q))
  }, [products, search])

  function choose(p: Product) {
    setSelected(p)
    setMode('add')
    setAmount('')
    setNotice(null)
    setHistory([])
    void loadHistory(p.id)
  }

  function back() {
    setSelected(null)
    setAmount('')
    setNotice(null)
  }

  const count = amount === '' ? 0 : parseInt(amount, 10)
  const sign = mode === 'add' ? 1 : -1
  const newStock = selected ? selected.stock + sign * count : 0
  const tooMuch = mode === 'reduce' && !!selected && count > selected.stock
  const canApply = !!selected && count > 0 && !tooMuch && !busy

  function bump(delta: number) {
    const next = Math.max(0, Math.min(999999, count + delta))
    setAmount(next === 0 ? '' : String(next))
  }

  // sign = 1 adds stock, sign = -1 reduces stock. The database does the maths.
  async function apply() {
    if (!selected || !Number.isFinite(count) || count <= 0) {
      setNotice({ text: 'Enter a number greater than 0.', tone: 'error' })
      return
    }

    setBusy(true)
    setNotice(null)

    const { data, error } = await supabase.rpc('adjust_stock', {
      p_product_id: selected.id,
      p_change: sign * count,
      p_reason: sign === 1 ? 'restock' : 'reduce'
    })

    setBusy(false)

    if (error) {
      setNotice({ text: error.message, tone: 'error' })
      return
    }

    // The function returns a table, so take the first row
    const row = (data as { new_stock: number }[] | null)?.[0]
    if (!row) {
      setNotice({ text: 'Stock was not updated.', tone: 'error' })
      return
    }

    const updatedStock = row.new_stock
    setProducts(list => list.map(p => (p.id === selected.id ? { ...p, stock: updatedStock } : p)))
    setSelected({ ...selected, stock: updatedStock })
    setAmount('')
    setNotice({ text: `${selected.name}: stock is now ${updatedStock}.`, tone: 'success' })
    void loadHistory(selected.id)
    onChanged()
  }

  const banner = notice && (
    <div
      role={notice.tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm font-medium',
        notice.tone === 'error'
          ? 'border-tomato-600/30 bg-tomato-600/10 text-tomato-700'
          : 'border-leaf-600/30 bg-leaf-600/10 text-leaf-700'
      )}
    >
      {notice.tone === 'error' ? (
        <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />
      ) : (
        <CheckCircleIcon className="mt-0.5 size-4 shrink-0" />
      )}
      <span>{notice.text}</span>
    </div>
  )

  /* ---------- Step 1: choose a product ---------- */
  if (!selected) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="space-y-3 border-b border-line px-5 py-4">
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-soft" />
            <input
              type="search"
              autoFocus
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search products"
              aria-label="Search products"
              className={cn(controlClass, 'pl-10')}
            />
          </div>
          {banner}
        </div>

        <ul className="min-h-0 flex-1 divide-y divide-line overflow-y-auto">
          {loading &&
            [0, 1, 2, 3, 4].map(i => (
              <li key={i} className="flex animate-pulse items-center gap-3 px-5 py-3">
                <span className="size-11 rounded-xl bg-leaf-100" />
                <span className="h-4 w-1/2 rounded bg-leaf-100" />
              </li>
            ))}

          {!loading &&
            visible.map(p => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => choose(p)}
                  className="group flex w-full items-center gap-3 px-5 py-3 text-left transition-colors hover:bg-leaf-50"
                >
                  <ProductThumb src={p.image_url} name={p.name} className="size-11" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{p.name}</span>
                    <span className="block text-sm text-ink-soft">{p.unit}</span>
                  </span>
                  <StockBadge stock={p.stock} />
                  <ChevronRightIcon className="size-4 shrink-0 text-ink-soft transition-transform group-hover:translate-x-0.5" />
                </button>
              </li>
            ))}

          {!loading && visible.length === 0 && (
            <li className="flex flex-col items-center gap-2 px-5 py-14 text-center">
              <span className="flex size-12 items-center justify-center rounded-full bg-leaf-100 text-leaf-700">
                <BoxIcon className="size-6" />
              </span>
              <p className="font-semibold">No products match “{search}”</p>
              <p className="text-sm text-ink-soft">Try a different name.</p>
            </li>
          )}
        </ul>
      </div>
    )
  }

  /* ---------- Step 2: adjust the chosen product ---------- */
  const previewTone = tooMuch
    ? 'text-tomato-700'
    : count === 0
      ? 'text-ink-soft'
      : mode === 'add'
        ? 'text-leaf-700'
        : 'text-amber-800'

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
        <button
          type="button"
          onClick={back}
          className="-ml-2 inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-leaf-700 transition-colors hover:bg-leaf-50"
        >
          <ArrowLeftIcon className="size-4" />
          All products
        </button>

        {/* Product + current stock */}
        <div className="flex items-center gap-4 rounded-2xl border border-line bg-leaf-50 p-4">
          <ProductThumb src={selected.image_url} name={selected.name} className="size-16" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-bold leading-tight">{selected.name}</p>
            <p className="text-sm text-ink-soft">{selected.unit}</p>
          </div>
          <div className="text-right">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">In stock</p>
            <p className="text-3xl font-bold leading-none tracking-tight">{selected.stock}</p>
          </div>
        </div>

        {banner}

        {/* Add / reduce */}
        <div
          role="group"
          aria-label="Stock action"
          className="grid grid-cols-2 gap-1 rounded-xl bg-leaf-100 p-1"
        >
          {(['add', 'reduce'] as const).map(m => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => setMode(m)}
              className={cn(
                'inline-flex h-10 items-center justify-center gap-1.5 rounded-lg text-sm font-semibold transition-all',
                mode === m
                  ? 'bg-white text-ink shadow-sm'
                  : 'text-ink-soft hover:text-ink'
              )}
            >
              {m === 'add' ? <PlusIcon className="size-4" /> : <MinusIcon className="size-4" />}
              {m === 'add' ? 'Add stock' : 'Reduce stock'}
            </button>
          ))}
        </div>

        {/* Amount */}
        <div>
          <label htmlFor="stock-amount" className="mb-1.5 block text-sm font-semibold">
            How many units?
          </label>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => bump(-1)}
              disabled={count <= 0}
              aria-label="Decrease amount"
              className="inline-flex size-12 shrink-0 items-center justify-center rounded-xl border border-line bg-white transition-colors hover:bg-leaf-50 disabled:opacity-40"
            >
              <MinusIcon />
            </button>
            <input
              id="stock-amount"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={amount}
              onChange={e => setAmount(e.target.value.replace(/\D/g, '').slice(0, 6))}
              onKeyDown={e => {
                if (e.key === 'Enter' && canApply) void apply()
              }}
              placeholder="0"
              className={cn(controlClass, 'h-12 text-center text-xl font-bold')}
            />
            <button
              type="button"
              onClick={() => bump(1)}
              aria-label="Increase amount"
              className="inline-flex size-12 shrink-0 items-center justify-center rounded-xl border border-line bg-white transition-colors hover:bg-leaf-50"
            >
              <PlusIcon />
            </button>
          </div>

          <div className="mt-2.5 flex flex-wrap gap-2">
            {QUICK_AMOUNTS.map(n => (
              <button
                key={n}
                type="button"
                onClick={() => bump(n)}
                className="h-8 rounded-full border border-line bg-white px-3 text-sm font-semibold transition-colors hover:border-leaf-600 hover:bg-leaf-50"
              >
                +{n}
              </button>
            ))}
            {count > 0 && (
              <button
                type="button"
                onClick={() => setAmount('')}
                className="h-8 px-2 text-sm font-semibold text-ink-soft hover:text-ink"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Result preview */}
        <div className="flex items-center justify-between rounded-xl border border-dashed border-field/60 px-4 py-3 text-sm">
          <span className="font-semibold text-ink-soft">New stock level</span>
          {tooMuch ? (
            <span className="font-semibold text-tomato-700">Only {selected.stock} in stock</span>
          ) : (
            <span className={cn('font-bold', previewTone)}>
              {selected.stock} → <span className="text-lg">{count === 0 ? selected.stock : newStock}</span>
            </span>
          )}
        </div>

        {/* History */}
        <section aria-labelledby="stock-history">
          <h3 id="stock-history" className="mb-2 text-sm font-semibold">
            Recent activity
          </h3>

          {history.length === 0 ? (
            <p className="rounded-xl bg-leaf-50 px-4 py-5 text-center text-sm text-ink-soft">
              No changes recorded yet.
            </p>
          ) : (
            <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
              {history.map(m => (
                <li key={m.id} className="flex items-center gap-3 px-3.5 py-2.5 text-sm">
                  <span
                    aria-hidden="true"
                    className={cn(
                      'flex size-8 shrink-0 items-center justify-center rounded-full',
                      m.change > 0
                        ? 'bg-leaf-600/10 text-leaf-700'
                        : 'bg-tomato-600/10 text-tomato-700'
                    )}
                  >
                    {m.change > 0 ? <PlusIcon className="size-4" /> : <MinusIcon className="size-4" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{reasonLabel(m.reason)}</span>
                    <span className="block text-xs text-ink-soft">{formatWhen(m.created_at)}</span>
                  </span>
                  <span className="text-right">
                    <span
                      className={cn(
                        'block font-bold',
                        m.change > 0 ? 'text-leaf-700' : 'text-tomato-700'
                      )}
                    >
                      {m.change > 0 ? `+${m.change}` : m.change}
                    </span>
                    <span className="block text-xs text-ink-soft">Stock {m.stock_after}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <footer className="border-t border-line bg-white px-5 py-4">
        <button
          type="button"
          disabled={!canApply}
          onClick={() => void apply()}
          className={cn('btn-primary !h-11 text-[15px]', mode === 'reduce' && '!bg-forest-900')}
        >
          {busy && <SpinnerIcon className="size-4" />}
          {busy
            ? 'Updating…'
            : count > 0
              ? mode === 'add'
                ? `Add ${count} to stock`
                : `Reduce stock by ${count}`
              : mode === 'add'
                ? 'Add stock'
                : 'Reduce stock'}
        </button>
      </footer>
    </div>
  )
}
