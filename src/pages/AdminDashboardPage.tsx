import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { SpinnerIcon } from '../components/admin/icons'
import { addDays, isoOf } from '../components/admin/orderHelpers'
import { controlClass } from '../components/admin/shared'
import { cn } from '../lib/cn'
import { formatRupees, loadCollection } from '../lib/Payments'
import type { RefundQueueState } from '../lib/useRefundQueue'
import type { CollectionSummary } from '../types/payments'

type Period = 'today' | 'yesterday' | 'week' | 'custom'

const PERIODS: { key: Period; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'week', label: 'Last 7 days' },
  { key: 'custom', label: 'Pick a date' }
]

function Figure({
  label,
  value,
  hint,
  tone
}: {
  label: string
  value: number
  hint?: string
  tone?: 'good' | 'warn'
}) {
  return (
    <div
      className={cn(
        'min-w-0 rounded-xl p-3',
        tone === 'warn' ? 'bg-amber-50 ring-1 ring-amber-300' : 'bg-leaf-50'
      )}
    >
      <p className="text-sm text-ink-soft">{label}</p>
      <p className="break-words text-xl font-bold sm:text-2xl">{formatRupees(value)}</p>
      {hint && <p className="mt-0.5 text-xs text-ink-soft">{hint}</p>}
    </div>
  )
}

export default function AdminDashboardPage() {
  const queue = useOutletContext<RefundQueueState>()
  const [summary, setSummary] = useState<CollectionSummary | null>(null)
  const [period, setPeriod] = useState<Period>('today')
  const [customDate, setCustomDate] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const seq = useRef(0)

  const load = useCallback(async () => {
    const mine = ++seq.current // a newer request makes this one stale
    setLoading(true)
    setError('')

    try {
      const todayIso = isoOf(new Date())
      let from: string | undefined
      let to: string | undefined

      if (period === 'yesterday') from = to = addDays(todayIso, -1)
      else if (period === 'week') {
        from = addDays(todayIso, -6)
        to = todayIso
      } else if (period === 'custom') {
        if (!customDate) {
          if (mine === seq.current) setLoading(false)
          return
        }
        from = to = customDate
      }

      const next = await loadCollection(from, to)
      if (mine === seq.current) setSummary(next)
    } catch (e) {
      if (mine === seq.current) setError((e as Error).message)
    } finally {
      if (mine === seq.current) setLoading(false)
    }
  }, [period, customDate])

  useEffect(() => {
    const counter = seq
    const first = window.setTimeout(() => void load(), 0)
    return () => {
      window.clearTimeout(first)
      counter.current++ // ignore anything still in flight
    }
  }, [load])

  const title =
    period === 'today' ? 'Today’s collection'
    : period === 'yesterday' ? 'Yesterday’s collection'
    : period === 'week' ? 'Collection, last 7 days'
    : 'Collection'

  return (
    <main className="px-4 py-5 sm:py-6">
      <div className="mx-auto max-w-4xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-bold">Dashboard</h1>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="btn-primary !h-11 !w-auto inline-flex items-center gap-2 px-5"
          >
            {loading && <SpinnerIcon className="size-4" />}
            Refresh
          </button>
        </div>

        {queue.count > 0 && (
          <Link
            to="/admin/refunds"
            className="flex items-center justify-between rounded-2xl border border-line bg-amber-50 p-4 font-semibold"
          >
            <span>Refunds pending</span>
            <span className="rounded-full bg-tomato-600 px-2.5 text-sm text-white">{queue.count}</span>
          </Link>
        )}

        <section aria-labelledby="money-title" className="space-y-4 rounded-2xl border border-line bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="money-title" className="font-bold">{title}</h2>
          </div>

          <div
            role="group"
            aria-label="Period"
            className="flex flex-wrap gap-2"
          >
            {PERIODS.map(p => (
              <button
                key={p.key}
                type="button"
                aria-pressed={period === p.key}
                onClick={() => setPeriod(p.key)}
                className={cn(
                  'inline-flex h-10 shrink-0 items-center rounded-full border px-4 text-sm font-semibold transition-colors',
                  period === p.key
                    ? 'border-leaf-600 bg-leaf-600 text-white'
                    : 'border-line bg-white hover:border-field hover:bg-leaf-50'
                )}
              >
                {p.label}
              </button>
            ))}
          </div>

          {period === 'custom' && (
            <div className="max-w-xs">
              <label htmlFor="collection-date" className="text-sm font-semibold">Date</label>
              <input
                id="collection-date"
                type="date"
                value={customDate}
                max={isoOf(new Date())}
                onChange={e => setCustomDate(e.target.value)}
                className={controlClass}
              />
            </div>
          )}

          {error && (
            <p role="alert" className="rounded-xl bg-red-100 p-3 text-sm font-semibold text-tomato-700">
              {error}
            </p>
          )}
          {loading && !summary && !error && <p className="text-sm">Loading…</p>}
          {period === 'custom' && !customDate && (
            <p className="text-sm text-ink-soft">Choose a date to see what was collected.</p>
          )}

          {summary && (
            <>
              <div className="rounded-xl bg-leaf-600 p-4 text-white">
                <p className="text-sm text-white/80">Total collected</p>
                <p className="break-words text-3xl font-bold">{formatRupees(summary.total)}</p>
                <p className="mt-1 text-sm text-white/80">
                  {summary.payments} {summary.payments === 1 ? 'payment' : 'payments'}
                  {summary.refunded > 0 && ` · ${formatRupees(summary.refunded)} refunded`}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:gap-3">
                <Figure label="Online collected" value={summary.online} hint="Razorpay payments" />
                <Figure label="COD collected" value={summary.cod} hint="Cash, UPI or card marked paid" />
                <Figure label="COD still to collect" value={summary.codPending} hint="Unpaid COD orders for these dates" />
                <Figure label="Refunds issued" value={summary.refunded} hint={`Net ${formatRupees(summary.net)}`} />
              </div>

              {summary.codUnpaidOrders > 0 && (
                <Link
                  to="/admin/orders"
                  className="block rounded-xl bg-amber-50 p-3 text-sm ring-1 ring-amber-300"
                >
                  <span className="font-bold text-amber-900">
                    {summary.codUnpaidOrders} delivered COD {summary.codUnpaidOrders === 1 ? 'order has' : 'orders have'} no payment recorded
                    ({formatRupees(summary.codUnpaidDelivered)}).
                  </span>{' '}
                  Open each order and tap “Cash received” so it shows up in the collection.
                </Link>
              )}

              <p className="text-xs text-ink-soft">
                Cash on delivery counts on the day you mark it as paid. Online payments count when Razorpay confirms them.
              </p>
            </>
          )}
        </section>
      </div>
    </main>
  )
}
