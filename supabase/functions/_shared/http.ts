// CORS, JSON helpers and the error wrapper shared by every edge function.
export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

/** An error whose message is safe to show to the customer. */
export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message)
    this.name = 'HttpError'
  }
}

const GENERIC = 'Something went wrong. Please try again.'

/** Wraps a handler: CORS preflight, POST-only, and `{ error }` JSON on failure. */
export function handle(fn: (req: Request) => Promise<Response>) {
  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
    try {
      if (req.method !== 'POST') throw new HttpError(405, 'Method not allowed')
      return await fn(req)
    } catch (e) {
      if (e instanceof HttpError) {
        if (e.status >= 500) console.error('HttpError', e.status, e.message)
        return json({ error: e.message }, e.status)
      }
      console.error('Unhandled error:', e instanceof Error ? e.message : e)
      return json({ error: GENERIC }, 500)
    }
  }
}
