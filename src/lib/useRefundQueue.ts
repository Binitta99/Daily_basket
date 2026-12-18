import { useCallback, useEffect, useRef, useState } from 'react'
import { loadRefundQueue } from './Payments'
import type { RefundQueueItem } from '../types/payments'

const REFRESH_MS = 60_000

// The refund queue, loaded once by AdminLayout and shared with the pages below it
// (the Refunds badge, the dashboard shortcut and the queue page use the same rows).
// Fetched on mount and after refund actions; refreshed at most every 60 s while
// the tab is visible. Calls that overlap share one request.
export function useRefundQueue() {
  const [rows, setRows] = useState<RefundQueueItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const inflight = useRef<Promise<void> | null>(null)
  const lastAt = useRef(0)
  const alive = useRef(true)

  const refetch = useCallback((): Promise<void> => {
    if (inflight.current) return inflight.current
    const p = loadRefundQueue()
      .then(next => {
        if (!alive.current) return // unmounted: ignore the response
        lastAt.current = Date.now()
        setRows(next)
        setError('')
      })
      .catch((e: unknown) => {
        if (alive.current) setError((e as Error).message)
      })
      .finally(() => {
        inflight.current = null
        if (alive.current) setLoading(false)
      })
    inflight.current = p
    return p
  }, [])

  useEffect(() => {
    alive.current = true
    let timer: number | undefined

    const stop = () => {
      window.clearInterval(timer)
      timer = undefined
    }
    const start = () => {
      if (timer === undefined) {
        timer = window.setInterval(() => {
          if (navigator.onLine) void refetch()
        }, REFRESH_MS)
      }
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        if (Date.now() - lastAt.current >= REFRESH_MS && navigator.onLine) void refetch()
        start()
      } else {
        stop()
      }
    }

    const first = window.setTimeout(() => void refetch(), 0)
    if (document.visibilityState === 'visible') start()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      alive.current = false
      window.clearTimeout(first)
      stop()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [refetch])

  return { rows, count: rows.length, loading, error, refetch }
}

export type RefundQueueState = ReturnType<typeof useRefundQueue>
