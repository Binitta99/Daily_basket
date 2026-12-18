import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { formatRupees, loadMoneySummary } from '../lib/Payments'
import type { RefundQueueState } from '../lib/useRefundQueue'
import type { MoneySummary } from '../types/payments'

function Figure({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl bg-leaf-50 p-3">
      <p className="text-sm text-ink-soft">{label}</p>
      <p className="text-2xl font-bold">{formatRupees(value)}</p>
    </div>
  )
}

export default function AdminDashboardPage() {
  const queue = useOutletContext<RefundQueueState>()
  const [summary, setSummary] = useState<MoneySummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const seq = useRef(0)

  const load = useCallback(async () => {
    const mine = ++seq.current // a newer request makes this one stale
    setLoading(true)
    setError('')
    try {
      const next = await loadMoneySummary()
      if (mine === seq.current) setSummary(next)
    } catch (e) {
      if (mine === seq.current) setError((e as Error).message)
    } finally {
      if (mine === seq.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    const counter = seq
    const first = window.setTimeout(() => void load(), 0)
    return () => {
      window.clearTimeout(first)
      counter.current++ // ignore anything still in flight
    }
  }, [load])

  return (
    <main className="p-4">
      <div className="mx-auto max-w-4xl space-y-5">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-2xl font-bold">Dashboard</h1>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="btn-primary !w-auto px-4"
          >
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

        <section aria-labelledby="money-title" className="space-y-3 rounded-2xl border border-line bg-white p-4">
          <h2 id="money-title" className="font-bold">Today’s money</h2>

          {error && <p role="alert" className="text-sm text-tomato-700">{error}</p>}
          {loading && !summary && <p className="text-sm">Loading…</p>}

          {summary && (
            <div className="grid grid-cols-2 gap-3">
              <Figure label="Online collected" value={summary.onlineCollected} />
              <Figure label="COD collected" value={summary.codCollected} />
              <Figure label="COD still to collect" value={summary.codToCollect} />
              <Figure label="Refunds issued" value={summary.refunded} />
            </div>
          )}
        </section>
      </div>
    </main>
  )
}
