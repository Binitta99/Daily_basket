import { useEffect, useRef } from 'react'
import { supabase } from './supabase'

interface Options {
  /** unique per screen, e.g. "admin-orders" */
  channel: string
  /** realtime filter, e.g. `user_id=eq.<uid>`; omit for admins (RLS still applies) */
  filter?: string
  /** safety net when realtime is off or dropped: refetch this often while visible */
  pollMs?: number
  enabled?: boolean
}

// Keeps a list fresh without a manual refresh: refetches when an order row
// changes (Supabase Realtime), when the tab regains focus, and on a slow timer.
export function useLiveRefresh(refresh: () => void, opts: Options) {
  const { channel, filter, pollMs = 20000, enabled = true } = opts
  const latest = useRef(refresh)
  useEffect(() => {
    latest.current = refresh
  })

  useEffect(() => {
    if (!enabled) return

    let timer: number | undefined
    const run = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => latest.current(), 400) // burst of events = one refetch
    }

    const ch = supabase
      .channel(channel)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders', ...(filter ? { filter } : {}) },
        run
      )
      .subscribe()

    const onVisible = () => {
      if (document.visibilityState === 'visible') run()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', run)
    window.addEventListener('online', run)

    const poll = window.setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine) latest.current()
    }, pollMs)

    return () => {
      window.clearTimeout(timer)
      window.clearInterval(poll)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', run)
      window.removeEventListener('online', run)
      void supabase.removeChannel(ch)
    }
  }, [channel, filter, pollMs, enabled])
}
