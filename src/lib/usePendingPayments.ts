import { useCallback, useEffect, useRef, useState } from 'react'
import { loadPendingPayments, reconcilePayment } from './Payments'
import type { PendingPayment } from '../types/payments'

const POLL_MS = 5000
const RECONCILE_MS = 15000 // each check calls Razorpay, so do it less often

const same = (a: PendingPayment[], b: PendingPayment[]) =>
  a.length === b.length &&
  a.every((r, i) => r.sessionId === b[i].sessionId && r.state === b[i].state && r.hasPayment === b[i].hasPayment)

// The customer's online payments that have not become a normal order.
// Polls every 5 s only while something is 'confirming', the tab is visible and
// the device is online. `onOrderAppeared` fires when a confirming payment turns
// into an order (its row disappears), so the caller can refetch orders.
export function usePendingPayments(onOrderAppeared?: () => void) {
  const [rows, setRows] = useState<PendingPayment[]>([])
  const inflight = useRef(false)
  const alive = useRef(true)
  const confirmingIds = useRef<Set<string>>(new Set())
  const appeared = useRef(onOrderAppeared)
  const checkedAt = useRef(new Map<string, number>())

  useEffect(() => {
    appeared.current = onOrderAppeared
  })

  const refetch = useCallback(async () => {
    if (inflight.current) return // no duplicate calls
    inflight.current = true
    try {
      const next = await loadPendingPayments()
      if (!alive.current) return // unmounted: ignore the response

      const nextIds = new Set(next.map(r => r.sessionId))
      const orderAppeared = [...confirmingIds.current].some(id => !nextIds.has(id))
      confirmingIds.current = new Set(
        next.filter(r => r.state === 'confirming').map(r => r.sessionId)
      )

      setRows(prev => (same(prev, next) ? prev : next))
      if (orderAppeared) appeared.current?.()

      // The payment window's answer may have been lost (network dropped), so
      // ask the server to check with Razorpay. The next poll shows the result.
      for (const id of confirmingIds.current) {
        if (Date.now() - (checkedAt.current.get(id) ?? 0) < RECONCILE_MS) continue
        checkedAt.current.set(id, Date.now())
        void reconcilePayment(id).catch(() => {
          /* try again on a later poll */
        })
      }
    } catch {
      /* offline or server error: keep what we have, try again later */
    } finally {
      inflight.current = false
    }
  }, [])

  // first load, and a refresh when the tab or network comes back
  useEffect(() => {
    alive.current = true
    const onShow = () => {
      if (document.visibilityState === 'visible') void refetch()
    }
    const first = window.setTimeout(() => void refetch(), 0)
    document.addEventListener('visibilitychange', onShow)
    window.addEventListener('online', onShow)
    return () => {
      alive.current = false
      window.clearTimeout(first)
      document.removeEventListener('visibilitychange', onShow)
      window.removeEventListener('online', onShow)
    }
  }, [refetch])

  const waiting = rows.some(r => r.state === 'confirming')

  // polling: only while something is confirming and the tab is visible
  useEffect(() => {
    if (!waiting) return
    let timer: number | undefined
    const start = () => {
      if (timer === undefined) timer = window.setInterval(() => {
        if (navigator.onLine) void refetch()
      }, POLL_MS)
    }
    const stop = () => {
      window.clearInterval(timer)
      timer = undefined
    }
    const onVisibility = () => (document.visibilityState === 'visible' ? start() : stop())

    onVisibility()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      stop()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [waiting, refetch])

  return rows
}
