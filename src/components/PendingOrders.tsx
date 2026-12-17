import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { discardQueuedOrder, retryQueuedOrder } from '../lib/offlineQueue'

export default function PendingOrders() {
  const rows = useLiveQuery(() => db.queuedOrders.toArray(), [], [])
  if (rows.length === 0) return null
  return (
    <section className="space-y-2">
      <h2 className="font-bold">Pending</h2>
      {rows.map((r) => (
        <div key={r.id} className="rounded-xl border border-line bg-amber-50 p-3 text-sm">
          <p className="font-semibold">
            {r.payload.items.reduce((n, i) => n + i.qty, 0)} items · {new Date(r.created_at).toLocaleString()}
          </p>
          <p>{r.error ? `Could not send: ${r.error}` : 'Saved on this phone. Will be sent when you are online.'}</p>
          {r.error && (
            <div className="mt-2 flex gap-3">
              <button type="button" className="link" onClick={() => void retryQueuedOrder(r.id!)}>Retry</button>
              <button type="button" className="font-semibold text-tomato-700" onClick={() => void discardQueuedOrder(r.id!)}>Discard</button>
            </div>
          )}
        </div>
      ))}
    </section>
  )
}