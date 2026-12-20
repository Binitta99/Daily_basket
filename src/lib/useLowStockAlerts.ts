import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'
import { isSoundEnabled, playOrderChime } from './orderAlertSound'

// One "product is running low" message for the admin.
export interface LowStockAlert {
  id: string
  productName: string
  stock: number
}

interface AlertRow {
  id: string
  product_name: string
  stock: number
}

const POLL_MS = 15000
const MAX_ALERTS = 5

const toAlert = (r: AlertRow): LowStockAlert => ({
  id: r.id,
  productName: r.product_name,
  stock: r.stock
})

// When the tab is in the background, also show a system notification.
async function showSystemNotification(a: LowStockAlert) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return
  const title = `Low stock: ${a.productName}`
  const body = a.stock === 0 ? 'Out of stock now.' : `Only ${a.stock} left.`
  try {
    const reg = await navigator.serviceWorker?.getRegistration()
    if (reg) {
      await reg.showNotification(title, {
        body,
        icon: '/pwa-192x192.png',
        badge: '/pwa-64x64.png',
        tag: `lowstock-${a.id}`,
        data: { url: '/admin/products' }
      })
      return
    }
    new Notification(title, { body, icon: '/pwa-192x192.png', tag: `lowstock-${a.id}` })
  } catch {
    /* notifications are a bonus: never break the page */
  }
}

/**
 * Tells the admin when an order brings a product down to 10 or fewer:
 * a banner, a chime, a vibration and (tab in background) a system notification.
 * New rows arrive through Supabase Realtime; a light poll is the backup.
 * (Phones that are closed get a Web Push from the low-stock-push edge function.)
 */
export function useLowStockAlerts() {
  const [alerts, setAlerts] = useState<LowStockAlert[]>([])
  const seen = useRef(new Set<string>())
  const baseline = useRef(false) // false until the first poll has remembered old alerts

  // rows must be newest first
  const announce = useCallback((rows: AlertRow[]) => {
    const fresh = rows.filter(r => r.product_name && !seen.current.has(r.id))
    if (fresh.length === 0) return
    fresh.forEach(r => seen.current.add(r.id))
    if (!baseline.current) return // alerts that already existed when the page opened

    const list = fresh.map(toAlert)
    setAlerts(prev => [...list, ...prev].slice(0, MAX_ALERTS))

    if (isSoundEnabled()) playOrderChime()
    navigator.vibrate?.([200, 100, 200])
    if (document.visibilityState === 'hidden') void showSystemNotification(list[0])
  }, [])

  const poll = useCallback(async () => {
    const first = !baseline.current
    const { data, error } = await supabase
      .from('low_stock_alerts')
      .select('id, product_name, stock')
      .order('created_at', { ascending: false })
      .limit(10)

    if (first) {
      // Everything already there is "old": remember it, alert only for later ones.
      ;((data as AlertRow[] | null) ?? []).forEach(r => seen.current.add(r.id))
      baseline.current = true
      return
    }
    if (error || !data) return // table missing or offline: ignore quietly
    announce(data as AlertRow[])
  }, [announce])

  useEffect(() => {
    void poll()
    const timer = window.setInterval(() => void poll(), POLL_MS)

    const channel = supabase
      .channel('admin-low-stock')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'low_stock_alerts' },
        // Don't trust the event's data: just re-read the newest rows from the table.
        () => void poll()
      )
      .subscribe()

    return () => {
      window.clearInterval(timer)
      void supabase.removeChannel(channel)
    }
  }, [poll])

  const dismiss = useCallback(
    (id: string) => setAlerts(prev => prev.filter(a => a.id !== id)),
    []
  )
  const dismissAll = useCallback(() => setAlerts([]), [])

  return { alerts, dismiss, dismissAll }
}