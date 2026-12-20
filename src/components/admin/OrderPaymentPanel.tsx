import { useState } from 'react'
import CopyId from '../CopyId'
import RefundButton from '../RefundButton'
import { cn } from '../../lib/cn'
import type { OrderRow } from '../../lib/Orders'
import {
  ADMIN_PAY_TEXT,
  COD_MODES,
  COD_MODE_LABEL,
  PAYMENT_ACTIONS,
  PAYMENT_LABEL,
  formatRupees,
  isPaidOnline,
  type CodMode,
  type PaymentAction,
  type PaymentRow,
  type PaymentStatus
} from '../../lib/Payments'
import { controlClass } from './shared'

interface Props {
  order: OrderRow
  history: PaymentRow[]
  onChanged: (orderId: string, status: PaymentStatus) => void
  onRefunded: (orderId: string) => void
}

// Payment actions for one order (same rules as before, now inside the detail drawer).
export default function OrderPaymentPanel({ order, history, onChanged, onRefunded }: Props) {
  const status = order.payment_status as PaymentStatus | undefined

  const [mode, setMode] = useState<CodMode>('cash')
  const [note, setNote] = useState('')
  const [chosen, setChosen] = useState('') // payment change picked in the dropdown
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const isCod = order.payment_method === 'cod'
  const allActions = status ? PAYMENT_ACTIONS[order.payment_method][status] : []
  // A cancelled order can no longer be marked paid or failed: only refunded.
  const actions =
    order.status === 'cancelled' ? allActions.filter(a => a.key === 'refund') : allActions
  const chosenAction: PaymentAction | undefined = actions.find(a => a.key === chosen)
  const needsMode = chosenAction?.key === 'paid' || chosenAction?.key === 'retry'
  const fieldsShown = new Set(chosenAction?.fields ?? [])

  // One tap for the most common case: the delivery person handed over the money.
  const canCollect = isCod && status === 'pending' && order.status !== 'cancelled'
  const onTheWay = order.status === 'out_for_delivery' || order.status === 'delivered'

  async function collect(collectMode: CodMode) {
    const pay = PAYMENT_ACTIONS.cod.pending.find(a => a.key === 'paid')
    if (!pay) return

    setBusy(true)
    setError('')

    try {
      await pay.run(order.id, { mode: collectMode, reference: '', note: '' })
      onChanged(order.id, 'paid')
      setChosen('')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function save() {
    if (!chosenAction) return

    setBusy(true)
    setError('')

    try {
      await chosenAction.run(order.id, { mode, reference: '', note })
      onChanged(order.id, chosenAction.to)
      setNote('')
      setMode('cash')
      setChosen('')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (!status) {
    return (
      <p className="text-sm text-tomato-700">Payment status was not loaded for this order.</p>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-ink-soft">
          {isCod
            ? 'Cash on Delivery. Record the payment once the cash is collected.'
            : ADMIN_PAY_TEXT.onlineNote}
        </p>

        <span className="rounded-full border border-line px-3 py-1 text-sm font-semibold">
          {PAYMENT_LABEL[status]}
        </span>
      </div>

      {canCollect && (
        <div
          className={cn(
            'space-y-2 rounded-xl p-3',
            onTheWay ? 'bg-amber-50 ring-1 ring-amber-300' : 'bg-leaf-50'
          )}
        >
          <p className="text-sm font-semibold">
            {onTheWay ? 'Money received?' : 'Money collected?'} {formatRupees(Number(order.total))} on delivery
          </p>
          <div className="grid grid-cols-3 gap-2">
            {(['cash', 'upi', 'card'] as const).map(m => (
              <button
                key={m}
                type="button"
                disabled={busy}
                onClick={() => void collect(m)}
                className="inline-flex h-11 items-center justify-center rounded-xl bg-leaf-600 px-2 text-sm font-bold text-white transition-colors hover:bg-leaf-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {COD_MODE_LABEL[m]}
              </button>
            ))}
          </div>
          <p className="text-xs text-ink-soft">Tap how the customer paid. It is added to today’s collection.</p>
        </div>
      )}

      {!isCod && order.razorpay_payment_id && (
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <strong>Payment ID:</strong> <CopyId id={order.razorpay_payment_id} />
        </p>
      )}

      {!isCod && (
        <RefundButton
          target={{ kind: 'order', orderId: order.id, amount: Number(order.total) }}
          eligible={isPaidOnline(order)}
          onRefunded={t => t.kind === 'order' && onRefunded(t.orderId)}
        />
      )}

      {status === 'refunded' && (
        <p className="text-sm">This payment is refunded. No further changes are possible.</p>
      )}

      {actions.length > 0 && (
        <div className="space-y-1">
          <label htmlFor={`paystatus-${order.id}`} className="text-sm font-semibold">
            Change payment status
          </label>

          <select
            id={`paystatus-${order.id}`}
            value={chosen}
            disabled={busy}
            onChange={e => setChosen(e.target.value)}
            className={controlClass}
          >
            <option value="">{PAYMENT_LABEL[status]} (current)</option>
            {actions.map(a => (
              <option key={a.key} value={a.key}>
                {PAYMENT_LABEL[a.to]}
              </option>
            ))}
          </select>
        </div>
      )}

      {needsMode && (
        <div className="space-y-1">
          <label htmlFor={`mode-${order.id}`} className="text-sm font-semibold">
            Paid by
          </label>

          <select
            id={`mode-${order.id}`}
            value={mode}
            disabled={busy}
            onChange={e => setMode(e.target.value as CodMode)}
            className={controlClass}
          >
            {COD_MODES.map(m => (
              <option key={m} value={m}>{COD_MODE_LABEL[m]}</option>
            ))}
          </select>
        </div>
      )}

      {fieldsShown.has('note') && (
        <div className="space-y-1">
          <label htmlFor={`note-${order.id}`} className="text-sm font-semibold">
            Note
          </label>

          <input
            id={`note-${order.id}`}
            value={note}
            disabled={busy}
            onChange={e => setNote(e.target.value)}
            placeholder="Why you are making this change"
            className={controlClass}
          />
        </div>
      )}

      {chosenAction && (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => void save()}
            className={chosenAction.danger ? 'btn-primary !w-auto px-5 !bg-tomato-600' : 'btn-primary !w-auto px-5'}
          >
            {busy ? 'Updating…' : `Save as ${PAYMENT_LABEL[chosenAction.to]}`}
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => setChosen('')}
            className="font-semibold"
          >
            Cancel
          </button>
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm text-tomato-700">
          {error}
        </p>
      )}

      {history.length > 0 && (
        <div className="space-y-2 border-t border-line pt-3">
          <h4 className="text-sm font-semibold">Payment history</h4>

          <ul className="space-y-2 text-sm">
            {history.map(entry => (
              <li key={entry.id} className="flex flex-wrap justify-between gap-x-3 gap-y-1">
                <span>
                  <strong className="capitalize">{entry.kind}</strong>
                  {entry.mode ? ` · ${entry.mode}` : ''}
                  {entry.reference ? ` · ${entry.reference}` : ''}
                  {entry.note ? ` · ${entry.note}` : ''}
                </span>

                <span className="text-ink-soft">
                  ₹{entry.amount} · {new Date(entry.created_at).toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
