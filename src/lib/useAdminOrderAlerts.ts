import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'
import {
  audioReady,
  isSoundEnabled,
  playOrderChime,
  setSoundEnabled,
  unlockAudio
} from './orderAlertSound'

export interface NewOrderAlert {
  id: string
  orderNo: number | null
  customer: string
  /** a new order (default) or a customer asking to cancel a confirmed one */
  kind?: 'order' | 'cancel'
}

interface OrderRow {
  id: string
  order_no: number | null
  customer_name: string | null
}

const POLL_MS = 15000
const MAX_ALERTS = 5

interface CancelRequestAlertRow {
  id: string
  orders: { order_no: number | null; customer_name: string | null } | null
}

const toCancelAlert = (r: CancelRequestAlertRow): NewOrderAlert => ({
  id: r.id,
  orderNo: r.orders?.order_no ?? null,
  customer: r.orders?.customer_name?.trim() || 'Customer',
  kind: 'cancel'
})

const toAlert = (r: OrderRow): NewOrderAlert => ({
  id: r.id,
  orderNo: r.order_no,
  customer: r.customer_name?.trim() || 'Customer'
})

// When the tab is in the background, also show a system notification.
async function showSystemNotification(a: NewOrderAlert) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return
  const cancel = a.kind === 'cancel'
  const title = cancel
    ? `Cancellation request${a.orderNo ? ` #${a.orderNo}` : ''}`
    : a.orderNo ? `New order #${a.orderNo}` : 'New order'
  const body = cancel
    ? `${a.customer} wants to cancel a confirmed order.`
    : `${a.customer} placed an order.`
  try {
    const reg = await navigator.serviceWorker?.getRegistration()
    if (reg) {
      await reg.showNotification(title, {
        body,
        icon: '/pwa-192x192.png',
        badge: '/pwa-64x64.png',
        tag: `order-${a.id}`,
        data: { url: '/admin/orders' }
      })
      return
    }
    new Notification(title, { body, icon: '/pwa-192x192.png', tag: `order-${a.id}` })
  } catch {
    /* notifications are a bonus: never break the page */
  }
}

/**
 * Tells the admin when a customer places an order: a banner, a chime, a
 * vibration and (tab in background) a system notification.
 *
 * Orders arrive through Supabase Realtime. A light poll runs as well, so alerts
 * still work if Realtime is not enabled yet or the connection drops.
 */
export function useAdminOrderAlerts() {
  const [alerts, setAlerts] = useState<NewOrderAlert[]>([])
  const [soundOn, setSoundOnState] = useState<boolean>(() => isSoundEnabled())
  const [soundReady, setSoundReady] = useState<boolean>(() => audioReady())

  const soundOnRef = useRef(soundOn)
  useEffect(() => {
    soundOnRef.current = soundOn
  })

  const seen = useRef(new Set<string>())
  const baseline = useRef(false)
  const seenCancel = useRef(new Set<string>())
  const [cancelPending, setCancelPending] = useState(0)
  const cancelBaseline = useRef(false)

  // rows must be newest first
  const announce = useCallback((rows: OrderRow[]) => {
    const fresh = rows.filter(r => !seen.current.has(r.id))
    if (fresh.length === 0) return
    fresh.forEach(r => seen.current.add(r.id))
    if (!baseline.current) return // orders that already existed when the page opened

    const list = fresh.map(toAlert)
    setAlerts(prev => [...list, ...prev].slice(0, MAX_ALERTS))

    if (soundOnRef.current) playOrderChime()
    navigator.vibrate?.([200, 100, 200])
    if (document.visibilityState === 'hidden') void showSystemNotification(list[0])
  }, [])

  const poll = useCallback(async () => {
    const first = !baseline.current
    const { data, error } = await supabase
      .from('orders')
      .select('id, order_no, customer_name')
      .order('created_at', { ascending: false })
      .limit(10)

    if (first) {
      // Everything already there is "old": remember it, alert only for later ones.
      ;((data as OrderRow[] | null) ?? []).forEach(r => seen.current.add(r.id))
      baseline.current = true
      return
    }
    if (error || !data) return
    announce(data as OrderRow[])
  }, [announce])

  // Open cancellation requests, newest first. Same idea as the order poll above.
  const pollCancel = useCallback(async () => {
    const first = !cancelBaseline.current
    const { data, error, count } = await supabase
      .from('order_cancel_requests')
      .select('id, orders(order_no, customer_name)', { count: 'exact' })
      .eq('status', 'pending')
      .order('created_at', { ascending: false })
      .limit(10)

    if (error || !data) return // table missing or offline: order alerts keep working
    setCancelPending(count ?? data.length)
    const rows = data as unknown as CancelRequestAlertRow[]

    if (first) {
      rows.forEach(r => seenCancel.current.add(r.id))
      cancelBaseline.current = true
      return
    }

    const fresh = rows.filter(r => !seenCancel.current.has(r.id))
    if (fresh.length === 0) return
    fresh.forEach(r => seenCancel.current.add(r.id))

    const list = fresh.map(toCancelAlert)
    setAlerts(prev => [...list, ...prev].slice(0, MAX_ALERTS))

    if (soundOnRef.current) playOrderChime()
    navigator.vibrate?.([200, 100, 200])
    if (document.visibilityState === 'hidden') void showSystemNotification(list[0])
  }, [])

  useEffect(() => {
    let alive = true
    let channel: ReturnType<typeof supabase.channel> | undefined

    const run = () => {
      if (alive && navigator.onLine) {
        void poll()
        void pollCancel()
      }
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') run()
    }

    const firstCancelPoll = window.setTimeout(() => void pollCancel(), 0)
    void poll().then(() => {
      if (!alive) return
      channel = supabase
        .channel('admin-new-orders')
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'orders' },
          payload => announce([payload.new as OrderRow])
        )
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'order_cancel_requests' },
          () => void pollCancel()
        )
        .subscribe()
    })

    const timer = window.setInterval(run, POLL_MS)
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', run)
    window.addEventListener('online', run)

    return () => {
      alive = false
      window.clearTimeout(firstCancelPoll)
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', run)
      window.removeEventListener('online', run)
      if (channel) void supabase.removeChannel(channel)
    }
  }, [poll, pollCancel, announce])

  // The first tap or key press anywhere lets the browser play sound.
  useEffect(() => {
    const remove = () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
    const unlock = () => {
      void unlockAudio().then(ok => {
        setSoundReady(ok)
        if (ok) remove()
      })
    }
    window.addEventListener('pointerdown', unlock)
    window.addEventListener('keydown', unlock)
    return remove
  }, [])

  const setSoundOn = useCallback(async (on: boolean) => {
    setSoundEnabled(on)
    setSoundOnState(on)
    if (on) {
      const ok = await unlockAudio()
      setSoundReady(ok)
      if (ok) playOrderChime(1) // let them hear what it sounds like
    }
  }, [])

  const dismiss = useCallback((id: string) => {
    setAlerts(prev => prev.filter(a => a.id !== id))
  }, [])

  const dismissAll = useCallback(() => setAlerts([]), [])

  return { alerts, dismiss, dismissAll, soundOn, soundReady, setSoundOn, cancelPending }
}
