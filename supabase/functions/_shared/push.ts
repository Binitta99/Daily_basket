// Web push to admins. Never throws: a push failure must not fail a payment.
import webpush from 'npm:web-push@3.6.7'
import { serviceClient } from './clients.ts'
import { env } from './env.ts'

export interface PushMessage { title: string; body: string; url: string }

interface SubRow { endpoint: string; p256dh: string; auth: string }

export async function notifyAdmins(msg: PushMessage): Promise<void> {
  try {
    webpush.setVapidDetails(env.vapidSubject, env.vapidPublicKey, env.vapidPrivateKey)
    const db = serviceClient()

    const { data: admins, error: aErr } = await db.from('profiles').select('id').eq('role', 'admin')
    if (aErr || !admins?.length) {
      if (aErr) console.error('push: admin lookup failed:', aErr.message)
      return
    }
    const { data: subs, error: sErr } = await db
      .from('push_subscriptions').select('endpoint, p256dh, auth')
      .in('user_id', admins.map(a => a.id as string))
    if (sErr || !subs?.length) {
      if (sErr) console.error('push: subscription lookup failed:', sErr.message)
      return
    }

    const payload = JSON.stringify(msg)
    const gone: string[] = []
    await Promise.allSettled((subs as SubRow[]).map(async s => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          payload,
          { timeout: 5000, TTL: 3600 },
        )
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode
        if (status === 404 || status === 410) gone.push(s.endpoint)
        else console.error('push send failed:', status ?? (e instanceof Error ? e.message : e))
      }
    }))
    if (gone.length) await db.from('push_subscriptions').delete().in('endpoint', gone)
  } catch (e) {
    console.error('notifyAdmins failed:', e instanceof Error ? e.message : e)
  }
}

export async function notifyCustomer(
  userId: string,
  msg: PushMessage,
): Promise<void> {
  try {
    webpush.setVapidDetails(
      env.vapidSubject,
      env.vapidPublicKey,
      env.vapidPrivateKey,
    )

    const db = serviceClient()

    // Get only this customer's browser subscriptions.
    const { data: subs, error } = await db
      .from('push_subscriptions')
      .select('endpoint, p256dh, auth')
      .eq('user_id', userId)

    if (error || !subs?.length) {
      if (error) console.error('Customer subscription lookup failed:', error.message)
      return
    }

    const gone: string[] = []

    await Promise.allSettled(
      subs.map(async (s: SubRow) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: s.endpoint,
              keys: {
                p256dh: s.p256dh,
                auth: s.auth,
              },
            },
            JSON.stringify(msg),
            { timeout: 5000, TTL: 3600 },
          )
        } catch (e) {
          const status = (e as { statusCode?: number }).statusCode

          if (status === 404 || status === 410) {
            gone.push(s.endpoint)
          } else {
            console.error(
              'Customer push failed:',
              status ?? (e instanceof Error ? e.message : e),
            )
          }
        }
      }),
    )

    if (gone.length) {
      await db
        .from('push_subscriptions')
        .delete()
        .in('endpoint', gone)
    }
  } catch (e) {
    console.error(
      'notifyCustomer failed:',
      e instanceof Error ? e.message : e,
    )
  }
}

