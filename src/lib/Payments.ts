import { supabase } from './supabase' // change to wherever your Supabase client is exported

export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded'

export const PAYMENT_LABEL: Record<PaymentStatus, string> = {
  pending: 'Pending',
  paid: 'Paid',
  failed: 'Failed',
  refunded: 'Refunded'
}

type Details = { mode: string; reference: string; note: string }

// The database only accepts these moves, so the UI offers only these.
// pending -> paid | failed, failed -> paid (retry), paid -> refunded
export type PaymentAction = {
  key: string
  label: string
  to: PaymentStatus
  danger?: boolean
  fields: Array<'reference' | 'note'>
  run: (orderId: string, d: Details) => Promise<void>
}

// Empty values are left out so the function's own defaults apply.
function clean(args: Record<string, string>) {
  return Object.fromEntries(
    Object.entries(args).filter(([, v]) => v.trim() !== '')
  )
}

async function call(fn: string, args: Record<string, string>) {
  const { error } = await supabase.rpc(fn, clean(args))
  if (error) throw new Error(error.message)
}

const markPaid = (id: string, d: Details) =>
  call('admin_mark_paid', {
    p_order_id: id,
    p_mode: d.mode,
    p_reference: d.reference,
    p_note: d.note
  })

const markFailed = (id: string, d: Details) =>
  call('admin_mark_payment_failed', { p_order_id: id, p_note: d.note })

const refund = (id: string, d: Details) =>
  call('admin_refund_payment', {
    p_order_id: id,
    p_note: d.note,
    p_reference: d.reference
  })

// A row of the order_payments ledger.
export type PaymentRow = {
  id: string
  order_id: string
  kind: string
  amount: number | string | null
  mode: string | null
  reference: string | null
  note: string | null
  created_by: string | null
  created_at: string
}

export const PAYMENT_ACTIONS: Record<PaymentStatus, PaymentAction[]> = {
  pending: [
    { key: 'paid', label: 'Mark paid', to: 'paid', fields: ['reference', 'note'], run: markPaid },
    { key: 'failed', label: 'Mark failed', to: 'failed', danger: true, fields: ['note'], run: markFailed }
  ],
  failed: [
    { key: 'retry', label: 'Mark paid (retry)', to: 'paid', fields: ['reference', 'note'], run: markPaid }
  ],
  paid: [
    { key: 'refund', label: 'Refund', to: 'refunded', danger: true, fields: ['reference', 'note'], run: refund }
  ],
  refunded: []
}

// Payment history per order, newest first.
export async function loadPayments(): Promise<Record<string, PaymentRow[]>> {
  const { data, error } = await supabase
    .from('order_payments')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) throw new Error(error.message)

  const byOrder: Record<string, PaymentRow[]> = {}
  for (const row of (data ?? []) as PaymentRow[]) {
    ;(byOrder[row.order_id] ??= []).push(row)
  }
  return byOrder
}