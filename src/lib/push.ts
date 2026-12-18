import { supabase } from './supabase'
import type { AlertState, PushSubscriptionInsert } from '../types/payments'

const VAPID_KEY = (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined)?.trim() ?? ''
const SW_WAIT_MS = 5000

/** Push is possible here (browser support and a VAPID key). */
export const pushSupported = () =>
  VAPID_KEY !== '' &&
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  'PushManager' in window &&
  'Notification' in window

// VAPID keys are base64url; the push API wants the raw bytes.
function keyToBytes(base64Url: string): Uint8Array<ArrayBuffer> {
  const padded = base64Url + '='.repeat((4 - (base64Url.length % 4)) % 4)
  const raw = atob(padded.replace(/-/g, '+').replace(/_/g, '/'))
  const bytes = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  return bytes
}

// `ready` never resolves when no service worker is registered (e.g. `npm run dev`),
// so give up after a few seconds instead of hanging.
async function registration(): Promise<ServiceWorkerRegistration> {
  const timeout = new Promise<never>((_, reject) =>
    window.setTimeout(
      () => reject(new Error('Order alerts need the installed app (production build).')),
      SW_WAIT_MS
    )
  )
  return Promise.race([navigator.serviceWorker.ready, timeout])
}

export async function getAlertState(): Promise<AlertState> {
  if (!pushSupported()) return 'unsupported'
  if (Notification.permission === 'denied') return 'denied'
  if (Notification.permission !== 'granted') return 'off'

  try {
    const reg = await navigator.serviceWorker.getRegistration()
    const sub = await reg?.pushManager.getSubscription()
    if (!sub) return 'off'

    // The browser can be subscribed for another admin: check the row is this user's.
    const { data, error } = await supabase
      .from('push_subscriptions')
      .select('endpoint')
      .eq('endpoint', sub.endpoint)
      .maybeSingle()
    if (error) return 'on'
    return data ? 'on' : 'off'
  } catch {
    return 'off'
  }
}

// Only call this from a tap: it is what asks for notification permission.
export async function enableOrderAlerts(): Promise<AlertState> {
  if (!pushSupported()) return 'unsupported'

  const permission = await Notification.requestPermission()
  if (permission === 'denied') return 'denied'
  if (permission !== 'granted') return 'off'

  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) throw new Error('Please log in again.')

  const reg = await registration()
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: keyToBytes(VAPID_KEY)
    }))

  const json = sub.toJSON()
  const p256dh = json.keys?.p256dh
  const authKey = json.keys?.auth
  if (!p256dh || !authKey) throw new Error("Couldn't turn on alerts on this device.")

  const row: PushSubscriptionInsert = {
    endpoint: sub.endpoint,
    user_id: auth.user.id,
    p256dh,
    auth: authKey
  }
  const { error } = await supabase
    .from('push_subscriptions')
    .upsert(row, { onConflict: 'endpoint' })

  if (error) {
    await sub.unsubscribe().catch(() => false) // do not stay half-subscribed
    throw new Error(error.message)
  }
  return 'on'
}

export async function disableOrderAlerts(): Promise<AlertState> {
  if (!pushSupported()) return 'unsupported'

  const reg = await navigator.serviceWorker.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  if (sub) {
    const { error } = await supabase
      .from('push_subscriptions')
      .delete()
      .eq('endpoint', sub.endpoint)
    if (error) throw new Error(error.message)
    await sub.unsubscribe()
  }
  return Notification.permission === 'denied' ? 'denied' : 'off'
}
