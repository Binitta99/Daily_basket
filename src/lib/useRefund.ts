import { useCallback, useEffect, useRef, useState } from 'react'
import { refundOnline } from './Payments'
import type { RefundTarget } from '../types/payments'

// The one refund handler for Razorpay money (order row and refund queue).
// Locked while a refund is in flight, so a double tap sends one request.
export function useRefund(onRefunded?: (target: RefundTarget) => void) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [refunded, setRefunded] = useState<number | null>(null) // rupees
  const inflight = useRef(false)
  const alive = useRef(true)
  const done = useRef(onRefunded)

  useEffect(() => {
    done.current = onRefunded
  })
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  const refund = useCallback(async (target: RefundTarget): Promise<boolean> => {
    if (inflight.current) return false
    inflight.current = true
    setBusy(true)
    setError('')
    try {
      await refundOnline(target)
      if (alive.current) setRefunded(target.amount)
      done.current?.(target) // the caller refetches, even if this row is gone
      return true
    } catch (e) {
      if (alive.current) setError((e as Error).message)
      return false
    } finally {
      inflight.current = false
      if (alive.current) setBusy(false)
    }
  }, [])

  return { refund, busy, error, refunded }
}
