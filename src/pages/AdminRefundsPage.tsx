import { useEffect, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import CopyId from '../components/CopyId'
import RefundButton from '../components/RefundButton'
import { ADMIN_PAY_TEXT, formatRupees } from '../lib/Payments'
import type { RefundQueueState } from '../lib/useRefundQueue'

export default function AdminRefundsPage() {
  const { rows, loading, error, refetch } = useOutletContext<RefundQueueState>()
  const [notice, setNotice] = useState('')

  // fresh list when the page opens (shares the layout's request if one is running)
  useEffect(() => {
    const first = window.setTimeout(() => void refetch(), 0)
    return () => window.clearTimeout(first)
  }, [refetch])

  return (
    <main className="p-4">
      <div className="mx-auto max-w-4xl space-y-5">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-2xl font-bold">Refunds</h1>
          <button
            type="button"
            onClick={() => void refetch()}
            disabled={loading}
            className="btn-primary !w-auto px-4"
          >
            Refresh
          </button>
        </div>

        {notice && <p role="status" className="font-semibold text-leaf-700">{notice}</p>}
        {error && <p role="alert" className="text-tomato-700">{error}</p>}
        {loading && rows.length === 0 && <p>Loading refunds…</p>}

        {!loading && !error && rows.length === 0 && (
          <p className="rounded-xl bg-white p-5">{ADMIN_PAY_TEXT.noRefunds}</p>
        )}

        <ul className="space-y-4">
          {rows.map(item => (
            <li key={item.key} className="space-y-3 rounded-2xl border border-line bg-white p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-bold">
                  {item.orderNo !== null ? `Order #${item.orderNo}` : ADMIN_PAY_TEXT.noOrder}
                </h2>
                <span className="text-lg font-bold">{formatRupees(item.amount)}</span>
              </div>

              <div className="space-y-1 text-sm">
                <p><strong>Customer:</strong> {item.customerName}</p>
                {item.phone && <p><strong>Phone:</strong> {item.phone}</p>}
                {item.paymentId && (
                  <p className="flex flex-wrap items-center gap-2">
                    <strong>Payment ID:</strong> <CopyId id={item.paymentId} />
                  </p>
                )}
                {item.reason && <p><strong>Reason:</strong> {item.reason}</p>}
                {item.refundError && (
                  <p className="text-tomato-700">
                    <strong>Last error:</strong> {item.refundError}
                    {item.attempts > 0 && ` (${item.attempts} ${item.attempts === 1 ? 'attempt' : 'attempts'})`}
                  </p>
                )}
                <p className="text-ink-soft">{new Date(item.createdAt).toLocaleString()}</p>
              </div>

              <RefundButton
                target={item.target}
                label={ADMIN_PAY_TEXT.retryRefund}
                onRefunded={t => {
                  setNotice(ADMIN_PAY_TEXT.refunded(t.amount))
                  void refetch()
                }}
              />
            </li>
          ))}
        </ul>
      </div>
    </main>
  )
}
