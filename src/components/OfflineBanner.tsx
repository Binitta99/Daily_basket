import { useEffect, useState } from 'react'
import { syncQueuedOrders } from '../lib/offlineQueue'

export default function OfflineBanner() {
  const [online, setOnline] = useState(navigator.onLine)

  useEffect(() => {
    const on = () => {
      setOnline(true)
      void syncQueuedOrders()
    }
    const off = () => setOnline(false)

    window.addEventListener('online', on)
    window.addEventListener('offline', off)

    // Also try once when the app opens, in case orders were left in the queue
    void syncQueuedOrders()

    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])

  if (online) return null
  return (
    <div role="status" className="bg-amber-100 px-4 py-2 text-center text-sm font-medium text-amber-900">
      You're offline. Showing saved products. Your cart is safe. Orders are saved and sent when you're back online.
    </div>
  )
}