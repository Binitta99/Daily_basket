// Request-body validation. Every failure is a 400 `{ error }`.
import { HttpError } from './http.ts'

export type Body = Record<string, unknown>

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const bad = (msg: string) => new HttpError(400, msg)

export async function readBody(req: Request): Promise<Body> {
  let parsed: unknown
  try {
    parsed = await req.json()
  } catch {
    throw bad('Invalid request body')
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw bad('Invalid request body')
  }
  return parsed as Body
}

export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v)

export function uuid(b: Body, key: string): string {
  const v = b[key]
  if (!isUuid(v)) throw bad(`Invalid ${key}`)
  return v
}

export function str(b: Body, key: string, max = 500): string {
  const v = b[key]
  if (typeof v !== 'string' || v.trim() === '' || v.length > max) throw bad(`Invalid ${key}`)
  return v
}

export function optStr(b: Body, key: string, max = 500): string | undefined {
  const v = b[key]
  if (v === undefined || v === null) return undefined
  if (typeof v !== 'string' || v.length > max) throw bad(`Invalid ${key}`)
  return v.trim() === '' ? undefined : v
}

export function oneOf<T extends string>(b: Body, key: string, allowed: readonly T[]): T {
  const v = b[key]
  if (typeof v !== 'string' || !(allowed as readonly string[]).includes(v)) {
    throw bad(`Invalid ${key}`)
  }
  return v as T
}

/** YYYY-MM-DD that is a real calendar date. */
export function dateStr(b: Body, key: string): string {
  const v = b[key]
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw bad(`Invalid ${key}`)
  const d = new Date(`${v}T00:00:00Z`)
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) throw bad(`Invalid ${key}`)
  return v
}

export function posInt(b: Body, key: string, max = 999): number {
  const v = b[key]
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1 || v > max) throw bad(`Invalid ${key}`)
  return v
}

export function uuidList(b: Body, key: string, max = 200): string[] {
  const v = b[key]
  if (!Array.isArray(v) || v.length > max || !v.every(isUuid)) throw bad(`Invalid ${key}`)
  return v as string[]
}
