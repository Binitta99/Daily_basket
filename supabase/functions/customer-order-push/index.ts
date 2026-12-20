
import { notifyCustomer } from '../_shared/push.ts'

Deno.serve(async (req: Request) => {
  try {
    if (req.method !== 'POST') {
      return new Response('Method not allowed', { status: 405 })
    }

    const secret = Deno.env.get('CUSTOMER_PUSH_WEBHOOK_SECRET')

    if (!secret || req.headers.get('Authorization') !== `Bearer ${secret}`) {
      return new Response('Unauthorized', { status: 401 })
    }

    const payload = await req.json()

    if (payload.type !== 'INSERT' || payload.table !== 'notifications') {
      return Response.json({ message: 'Event ignored' })
    }

    const record = payload.record

    if (
      !record ||
      typeof record.user_id !== 'string' ||
      typeof record.title !== 'string' ||
      typeof record.message !== 'string' ||
      record.type !== 'order_status'
    ) {
      return new Response('Invalid notification data', { status: 400 })
    }

    await notifyCustomer(record.user_id, {
      title: record.title,
      body: record.message,
      url: '/orders',
    })

    return Response.json({ success: true })
  } catch (error) {
    console.error(
      'Customer order push function failed:',
      error instanceof Error ? error.message : error,
    )

    return Response.json(
      { error: 'Unable to process customer push notification' },
      { status: 500 },
    )
  }
})
