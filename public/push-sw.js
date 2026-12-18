// Extra service-worker code, loaded by the generated PWA worker (workbox.importScripts).
// The server sends one push per new paid order: { title, body, url }.

self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    try {
      data = { body: event.data.text() }
    } catch {
      data = {}
    }
  }

  const title = data.title || 'New order'
  const options = {
    body: data.body || 'A new paid order is waiting.',
    icon: '/pwa-192x192.png',
    badge: '/pwa-64x64.png',
    data: { url: typeof data.url === 'string' && data.url ? data.url : '/admin/orders' }
  }
  event.waitUntil(self.registration.showNotification(title, options))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()

  // only ever open pages of this app
  let target = new URL('/admin/orders', self.location.origin)
  try {
    const wanted = new URL(event.notification.data && event.notification.data.url, self.location.origin)
    if (wanted.origin === self.location.origin) target = wanted
  } catch {
    /* keep the default */
  }

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const open = windows.find((c) => new URL(c.url).origin === self.location.origin)
      if (open) {
        const focused = await open.focus()
        if (focused && 'navigate' in focused) {
          await focused.navigate(target.href)
        }
        return
      }
      await self.clients.openWindow(target.href)
    })()
  )
})
