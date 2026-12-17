import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from './supabase'
import type { EdgeErrorBody } from '../types/payments'

const GENERIC = 'Something went wrong. Please try again.'

// The single way to call an edge function. The user's JWT is sent automatically.
// Failures always become an Error whose message is the function's `{ error }` text.
// A dropped connection becomes a TypeError so `isNetworkError()` recognises it.
export async function invokeEdge<T>(name: string, body: object): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T>(name, {
    body: body as Record<string, unknown>
  })

  if (!error) return data as T

  if (error instanceof FunctionsFetchError) {
    throw new TypeError('Network error. Check your connection.')
  }

  if (error instanceof FunctionsHttpError) {
    let message = GENERIC
    try {
      const parsed = (await (error.context as Response).json()) as Partial<EdgeErrorBody>
      if (typeof parsed.error === 'string' && parsed.error) message = parsed.error
    } catch {
      /* body was not JSON: keep the generic message */
    }
    throw new Error(message)
  }

  throw new Error(error.message || GENERIC)
}
