import { cn } from '../../lib/cn'
import { STATUS_LABEL } from '../../lib/Orders'
import type { OrderStatus } from '../../types'
import { STATUS_DOT, STATUS_TONE } from './orderHelpers'

/** Small coloured pill for the delivery status of an order. */
export default function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold',
        STATUS_TONE[status]
      )}
    >
      <span aria-hidden="true" className={cn('size-1.5 rounded-full', STATUS_DOT[status])} />
      {STATUS_LABEL[status]}
    </span>
  )
}
