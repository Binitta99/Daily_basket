import {
  paymentBadgeLabel,
  paymentTone
} from '../lib/Payments'
import type { PaymentMethod } from '../types'
import type {
  PaymentStatus,
  PaymentTone,
  PaymentVariant
} from '../types/payments'

const TONE: Record<PaymentTone, string> = {
  success: 'bg-leaf-100 text-leaf-700',
  neutral: 'bg-gray-100 text-ink-soft',
  warning: 'bg-amber-100 text-amber-900',
  danger: 'bg-red-100 text-tomato-700',
  info: 'bg-sky-100 text-sky-900'
}

interface Props {
  method: PaymentMethod
  status: PaymentStatus
  variant?: PaymentVariant
}

export default function PaymentBadge({ method, status, variant = 'customer' }: Props) {
  return (
    <span
      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONE[paymentTone(method, status, variant)]}`}
    >
      {paymentBadgeLabel(method, status, variant)}
    </span>
  )
}
