import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import ConfirmDialog from '../components/ConfirmDialog'
import OrderDetailDrawer from '../components/admin/OrderDetailDrawer'
import OrdersTable from '../components/admin/OrdersTable'
import Toast, { type ToastMessage } from '../components/admin/Toast'
import { SearchIcon, SpinnerIcon } from '../components/admin/icons'
import { btnSecondary, controlClass } from '../components/admin/shared'
import {
  ALL_STATUSES,
  addDays,
  isoOf,
  nextStep,
  orderLabel,
  rupees
} from '../components/admin/orderHelpers'
import { cn } from '../lib/cn'
import {
  decideCancellation,
  loadAllOrders,
  loadCancelRequests,
  loadCancellations,
  updateOrderStatus,
  STATUS_LABEL,
  type CancelInfo,
  type CancelRequest,
  type OrderRow
} from '../lib/Orders'
import {
  PAYMENT_LABEL,
  isPaidOnline,
  loadCollection,
  loadPayments,
  paymentMethodLabel,
  type PaymentRow,
  type PaymentStatus
} from '../lib/Payments'
import type { OrderStatus, PaymentMethod } from '../types'

const METHODS: PaymentMethod[] = ['cod', 'razorpay']
const PAY_STATUSES = Object.keys(PAYMENT_LABEL) as PaymentStatus[]
const PAGE_SIZES = [10, 25, 50, 100]
const REFRESH_MS = 60_000

type StatusTab = 'all' | 'cancel_requests' | OrderStatus
type DateFilter = 'all' | 'today' | 'tomorrow' | 'yesterday' | 'week' | 'custom'
type SortKey = 'newest' | 'oldest' | 'delivery' | 'high' | 'low'

const DATE_LABEL: Record<DateFilter, string> = {
  all: 'Any date',
  today: 'Today',
  tomorrow: 'Tomorrow',
  yesterday: 'Yesterday',
  week: 'Last 7 days',
  custom: 'Pick a date…'
}

const SORT_LABEL: Record<SortKey, string> = {
  newest: 'Newest first',
  oldest: 'Oldest first',
  delivery: 'Delivery date',
  high: 'Highest total',
  low: 'Lowest total'
}

function matchesDate(o: OrderRow, filter: DateFilter, custom: string, today: string): boolean {
  if (filter === 'all' || !today) return true
  const day = o.delivery_date ?? isoOf(new Date(o.created_at))

  switch (filter) {
    case 'today': return day === today
    case 'tomorrow': return day === addDays(today, 1)
    case 'yesterday': return day === addDays(today, -1)
    case 'week': return day >= addDays(today, -6) && day <= today
    case 'custom': return custom === '' || day === custom
  }
}

function matchesSearch(o: OrderRow, q: string): boolean {
  if (!q) return true
  const text = q.replace(/^#/, '').toLowerCase()
  return (
    String(o.order_no ?? '').includes(text) ||
    o.customer_name.toLowerCase().includes(text) ||
    o.phone.replace(/\s/g, '').includes(text.replace(/\s/g, '')) ||
    (o.razorpay_payment_id ?? '').toLowerCase().includes(text)
  )
}

function sortOrders(list: OrderRow[], sort: SortKey): OrderRow[] {
  const byCreated = (a: OrderRow, b: OrderRow) => b.created_at.localeCompare(a.created_at)
  const copy = [...list]

  switch (sort) {
    case 'oldest': return copy.sort((a, b) => -byCreated(a, b))
    case 'high': return copy.sort((a, b) => Number(b.total) - Number(a.total) || byCreated(a, b))
    case 'low': return copy.sort((a, b) => Number(a.total) - Number(b.total) || byCreated(a, b))
    case 'delivery':
      return copy.sort(
        (a, b) =>
          (a.delivery_date ?? '9999').localeCompare(b.delivery_date ?? '9999') || byCreated(a, b)
      )
    default: return copy.sort(byCreated)
  }
}

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<OrderRow[]>([])
  const [payments, setPayments] = useState<Record<string, PaymentRow[]>>({})
  const [cancellations, setCancellations] = useState<Record<string, CancelInfo>>({})
  const [requests, setRequests] = useState<Record<string, CancelRequest>>({})
  const [deciding, setDeciding] = useState<string | null>(null) // request id
  const [approveTarget, setApproveTarget] = useState<{ order: OrderRow; request: CancelRequest } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)
  const [collectedToday, setCollectedToday] = useState<number | null>(null)

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [cancelTarget, setCancelTarget] = useState<OrderRow | null>(null)
  const [saving, setSaving] = useState<string | null>(null)
  const [toast, setToast] = useState<ToastMessage | null>(null)

  // filters
  const [search, setSearch] = useState('')
  const [tab, setTab] = useState<StatusTab>('all')
  const [methodFilter, setMethodFilter] = useState<'all' | PaymentMethod>('all')
  const [payFilter, setPayFilter] = useState<'all' | PaymentStatus>('all')
  const [dateFilter, setDateFilter] = useState<DateFilter>('all')
  const [customDate, setCustomDate] = useState('')
  const [sort, setSort] = useState<SortKey>('newest')
  const [pageSize, setPageSize] = useState(25)
  const [page, setPage] = useState(0)

  // current time, refreshed every minute (used for "today" and "waiting" labels)
  const [now, setNow] = useState(0)
  const seq = useRef(0)
  const busyRef = useRef(false)

  const notify = useCallback((text: string, tone: ToastMessage['tone'] = 'success') => {
    setToast({ id: Date.now(), text, tone })
  }, [])
  const dismissToast = useCallback(() => setToast(null), [])

  // `silent` keeps the list on screen (auto refresh, after a refund, after an action).
  const fetchOrders = useCallback(async (silent = false) => {
    const mine = ++seq.current // a newer request makes this one stale
    if (!silent) setLoading(true)
    setError('')

    try {
      const [result, paymentRows, cancelRows, requestRows, collection] = await Promise.all([
        loadAllOrders(),
        loadPayments().catch((): Record<string, PaymentRow[]> => ({})),
        loadCancellations().catch((): Record<string, CancelInfo> => ({})),
        loadCancelRequests().catch((): Record<string, CancelRequest> => ({})),
        loadCollection().catch(() => null)
      ])
      if (mine !== seq.current) return
      setOrders(result)
      setPayments(paymentRows)
      setCancellations(cancelRows)
      setRequests(requestRows)
      setCollectedToday(collection ? collection.total : null)
      setUpdatedAt(new Date())
    } catch (e) {
      if (mine === seq.current) setError((e as Error).message)
    } finally {
      if (mine === seq.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    const counter = seq
    const first = window.setTimeout(() => void fetchOrders(), 0)
    return () => {
      window.clearTimeout(first)
      counter.current++ // ignore anything still in flight after leaving the page
    }
  }, [fetchOrders])

  useEffect(() => {
    const tick = () => setNow(Date.now())
    const first = window.setTimeout(tick, 0)
    const id = window.setInterval(tick, 60_000)
    return () => {
      window.clearTimeout(first)
      window.clearInterval(id)
    }
  }, [])

  useEffect(() => {
    busyRef.current = saving !== null || cancelTarget !== null || deciding !== null || approveTarget !== null
  }, [saving, cancelTarget, deciding, approveTarget])

  // quiet auto refresh while the tab is visible
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible' && !busyRef.current) void fetchOrders(true)
    }, REFRESH_MS)
    return () => window.clearInterval(id)
  }, [fetchOrders])

  // while the drawer is open the toast lives inside it, so it needs its own timer
  useEffect(() => {
    if (!toast || !selectedId) return
    const t = window.setTimeout(() => setToast(null), toast.tone === 'error' ? 6000 : 3500)
    return () => window.clearTimeout(t)
  }, [toast, selectedId])

  const today = now ? isoOf(new Date(now)) : ''
  const selected = useMemo(
    () => orders.find(o => o.id === selectedId) ?? null,
    [orders, selectedId]
  )

  // Everything except the status tab, so the tab counts match the filters.
  const base = useMemo(
    () =>
      orders.filter(
        o =>
          (methodFilter === 'all' || o.payment_method === methodFilter) &&
          (payFilter === 'all' || o.payment_status === payFilter) &&
          matchesDate(o, dateFilter, customDate, today) &&
          matchesSearch(o, search.trim())
      ),
    [orders, methodFilter, payFilter, dateFilter, customDate, today, search]
  )

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: base.length }
    for (const s of ALL_STATUSES) c[s] = 0
    for (const o of base) c[o.status]++
    c.cancel_requests = base.filter(o => requests[o.id]?.status === 'pending').length
    return c
  }, [base, requests])

  const filtered = useMemo(
    () =>
      sortOrders(
        tab === 'all'
          ? base
          : tab === 'cancel_requests'
            ? base.filter(o => requests[o.id]?.status === 'pending')
            : base.filter(o => o.status === tab),
        sort
      ),
    [base, tab, sort, requests]
  )

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const current = Math.min(page, pages - 1)
  const rows = filtered.slice(current * pageSize, (current + 1) * pageSize)
  const from = filtered.length === 0 ? 0 : current * pageSize + 1
  const to = Math.min(filtered.length, (current + 1) * pageSize)

  const filtersActive =
    search !== '' ||
    tab !== 'all' ||
    methodFilter !== 'all' ||
    payFilter !== 'all' ||
    dateFilter !== 'all'

  function clearFilters() {
    setSearch('')
    setTab('all')
    setMethodFilter('all')
    setPayFilter('all')
    setDateFilter('all')
    setCustomDate('')
    setPage(0)
  }

  // Overview of the whole shop (ignores the filters).
  const stats = useMemo(() => {
    let fresh = 0
    let progress = 0
    let deliveries = 0
    let asked = 0

    for (const o of orders) {
      if (requests[o.id]?.status === 'pending' && o.status !== 'cancelled') asked++
      if (o.status === 'placed') fresh++
      else if (o.status === 'confirmed' || o.status === 'packed' || o.status === 'out_for_delivery') progress++

      if (today && o.status !== 'cancelled') {
        if (o.delivery_date === today) deliveries++
      }
    }
    return { fresh, progress, deliveries, asked }
  }, [orders, today, requests])

  // ---- Actions ----------------------------------------------------------------

  async function changeStatus(order: OrderRow, status: OrderStatus) {
    if (status === 'placed') return
    setSaving(order.id)
    setError('')

    try {
      await updateOrderStatus(
        order.id,
        status,
        status === 'cancelled' ? 'Cancelled by admin' : undefined
      )

      setOrders(previous => previous.map(o => (o.id === order.id ? { ...o, status } : o)))
      notify(
        status === 'cancelled'
          ? `Order ${orderLabel(order)} cancelled`
          : `Order ${orderLabel(order)} is now ${STATUS_LABEL[status]}`
      )
      // a cancel returns stock and writes a history note: refetch so both show
      if (status === 'cancelled') void fetchOrders(true)
    } catch (e) {
      notify((e as Error).message, 'error')
      void fetchOrders(true) // put everything back to what the database says
    } finally {
      setSaving(null)
    }
  }

  function requestStatus(order: OrderRow, status: OrderStatus) {
    if (status === 'cancelled') setCancelTarget(order)
    else void changeStatus(order, status)
  }

  function advance(order: OrderRow) {
    const next = nextStep(order.status)
    if (next) void changeStatus(order, next)
  }

  function paymentChanged(orderId: string, payment_status: PaymentStatus) {
    setOrders(previous => previous.map(o => (o.id === orderId ? { ...o, payment_status } : o)))
    notify(`Payment marked ${PAYMENT_LABEL[payment_status].toLowerCase()}`)

    // the database may have added a history row
    void loadPayments().then(setPayments).catch(() => undefined)
    // and today's collection just changed
    void loadCollection().then(c => setCollectedToday(c.total)).catch(() => undefined)
  }

  // Razorpay refund done: show it at once, then refetch orders and history.
  function refundDone(orderId: string) {
    setOrders(previous =>
      previous.map(o => (o.id === orderId ? { ...o, payment_status: 'refunded' } : o))
    )
    void fetchOrders(true)
  }

  async function decide(order: OrderRow, request: CancelRequest, approve: boolean, note?: string) {
    setDeciding(request.id)

    try {
      await decideCancellation(request.id, approve, note)
      notify(
        approve
          ? `Order ${orderLabel(order)} cancelled and stock returned`
          : `Cancellation request for ${orderLabel(order)} rejected`
      )
    } catch (e) {
      notify((e as Error).message, 'error')
    } finally {
      await fetchOrders(true) // show what the database now says, whatever happened
      setDeciding(null)
    }
  }

  function closeDrawer() {
    setSelectedId(null)
    setToast(null)
  }

  const showEmpty = !loading && filtered.length === 0 && !error

  return (
    <main className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Orders</h1>
          <p className="text-sm text-ink-soft">
            {updatedAt
              ? `Updated ${updatedAt.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })} · refreshes every minute`
              : 'Loading…'}
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void fetchOrders()}
            disabled={loading}
            className="btn-primary !h-11 !w-auto inline-flex items-center gap-2 px-5"
          >
            {loading && <SpinnerIcon className="size-4" />}
            Refresh
          </button>
        </div>
      </div>

      {/* Overview */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {[
          { label: 'Cancel requests', value: String(stats.asked), hint: 'Waiting for your decision', accent: stats.asked > 0 },
          { label: 'New orders', value: String(stats.fresh), hint: 'Waiting to be confirmed', accent: stats.fresh > 0 },
          { label: 'In progress', value: String(stats.progress), hint: 'Confirmed, packed or on the way' },
          { label: 'Deliveries today', value: String(stats.deliveries), hint: 'Scheduled for today' },
          {
            label: 'Collected today',
            value: collectedToday === null ? '—' : rupees(collectedToday),
            hint: 'Cash and online received'
          }
        ].map((card, index, all) => (
          <div
            key={card.label}
            className={cn(
              'min-w-0 rounded-2xl border bg-white p-3 sm:p-4',
              card.accent ? 'border-amber-300' : 'border-line',
              // an odd card at the end uses the full width on phones
              index === all.length - 1 && all.length % 2 === 1 && 'col-span-2 sm:col-span-1'
            )}
          >
            <p className="text-sm text-ink-soft">{card.label}</p>
            <p className="mt-1 break-words text-xl font-bold sm:text-2xl">{card.value}</p>
            <p className="mt-0.5 text-xs text-ink-soft">{card.hint}</p>
          </div>
        ))}
      </div>

      {/* Search and filters */}
      <div className="space-y-3 rounded-2xl border border-line bg-white p-3 sm:p-4">
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-ink-soft" />
          <label htmlFor="order-search" className="sr-only">Search orders</label>
          <input
            id="order-search"
            type="search"
            value={search}
            onChange={e => {
              setSearch(e.target.value)
              setPage(0)
            }}
            placeholder="Search order #, name or phone"
            className={cn(controlClass, 'pl-11')}
          />
        </div>

        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          <div className="min-w-0">
            <label htmlFor="filter-method" className="mb-1 block text-xs font-semibold text-ink-soft">Method</label>
            <select
              id="filter-method"
              value={methodFilter}
              onChange={e => {
                setMethodFilter(e.target.value as 'all' | PaymentMethod)
                setPage(0)
              }}
              className={controlClass}
            >
              <option value="all">All</option>
              {METHODS.map(m => (
                <option key={m} value={m}>{paymentMethodLabel(m, 'admin')}</option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label htmlFor="filter-payment" className="mb-1 block text-xs font-semibold text-ink-soft">Payment</label>
            <select
              id="filter-payment"
              value={payFilter}
              onChange={e => {
                setPayFilter(e.target.value as 'all' | PaymentStatus)
                setPage(0)
              }}
              className={controlClass}
            >
              <option value="all">All</option>
              {PAY_STATUSES.map(st => (
                <option key={st} value={st}>{PAYMENT_LABEL[st]}</option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label htmlFor="filter-date" className="mb-1 block text-xs font-semibold text-ink-soft">Delivery date</label>
            <select
              id="filter-date"
              value={dateFilter}
              onChange={e => {
                setDateFilter(e.target.value as DateFilter)
                setPage(0)
              }}
              className={controlClass}
            >
              {(Object.keys(DATE_LABEL) as DateFilter[]).map(d => (
                <option key={d} value={d}>{DATE_LABEL[d]}</option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label htmlFor="sort-orders" className="mb-1 block text-xs font-semibold text-ink-soft">Sort by</label>
            <select
              id="sort-orders"
              value={sort}
              onChange={e => {
                setSort(e.target.value as SortKey)
                setPage(0)
              }}
              className={controlClass}
            >
              {(Object.keys(SORT_LABEL) as SortKey[]).map(k => (
                <option key={k} value={k}>{SORT_LABEL[k]}</option>
              ))}
            </select>
          </div>
        </div>

        {dateFilter === 'custom' && (
          <div className="max-w-xs">
            <label htmlFor="custom-date" className="text-sm font-semibold">Delivery date</label>
            <input
              id="custom-date"
              type="date"
              value={customDate}
              onChange={e => {
                setCustomDate(e.target.value)
                setPage(0)
              }}
              className={controlClass}
            />
          </div>
        )}
      </div>

      {/* Status tabs with counts */}
      <div
        role="group"
        aria-label="Filter by delivery status"
        className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0"
      >
        {(['all', 'cancel_requests', ...ALL_STATUSES] as StatusTab[]).map(s => {
          const active = tab === s
          return (
            <button
              key={s}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setTab(s)
                setPage(0)
              }}
              className={cn(
                'inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors',
                active
                  ? 'border-leaf-600 bg-leaf-600 text-white'
                  : 'border-line bg-white text-ink hover:border-field hover:bg-leaf-50'
              )}
            >
              {s === 'all' ? 'All' : s === 'cancel_requests' ? 'Cancel requests' : STATUS_LABEL[s]}
              <span
                className={cn(
                  'min-w-5 rounded-full px-1.5 text-center text-xs leading-5',
                  active
                    ? 'bg-white/20 text-white'
                    : s === 'cancel_requests' && (counts[s] ?? 0) > 0
                      ? 'bg-tomato-600 text-white'
                      : 'bg-leaf-100 text-leaf-700'
                )}
              >
                {counts[s] ?? 0}
              </span>
            </button>
          )
        })}
      </div>

      {error && (
        <p role="alert" className="rounded-xl bg-red-100 p-3 text-sm font-semibold text-tomato-700">
          {error}
        </p>
      )}

      {/* List */}
      {loading && orders.length === 0 ? (
        <div className="space-y-2" aria-busy="true" aria-label="Loading orders">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="h-16 animate-pulse rounded-2xl bg-white" />
          ))}
        </div>
      ) : showEmpty ? (
        <div className="rounded-2xl border border-line bg-white px-5 py-10 text-center">
          <p className="font-semibold">
            {orders.length === 0 ? 'No orders yet' : 'No orders match these filters'}
          </p>
          <p className="mt-1 text-sm text-ink-soft">
            {orders.length === 0
              ? 'New orders will appear here as soon as customers place them.'
              : 'Try a different search or clear the filters.'}
          </p>
          {filtersActive && (
            <button type="button" onClick={clearFilters} className={cn(btnSecondary, 'mt-4')}>
              Clear filters
            </button>
          )}
        </div>
      ) : (
        <OrdersTable
          orders={rows}
          now={now}
          today={today}
          savingId={saving}
          requests={requests}
          onOpen={o => setSelectedId(o.id)}
          onAdvance={advance}
        />
      )}

      {/* Pagination */}
      {filtered.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <p className="text-ink-soft">
            Showing {from}–{to} of {filtered.length}
            {filtersActive && (
              <>
                {' · '}
                <button type="button" onClick={clearFilters} className="link">Clear filters</button>
              </>
            )}
          </p>

          <div className="flex w-full flex-wrap items-center justify-between gap-3 sm:w-auto sm:justify-end">
            <label className="flex items-center gap-2 text-ink-soft">
              Per page
              <select
                value={pageSize}
                onChange={e => {
                  setPageSize(Number(e.target.value))
                  setPage(0)
                }}
                className="h-10 rounded-lg border border-field bg-white px-2 text-ink"
              >
                {PAGE_SIZES.map(n => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPage(current - 1)}
                disabled={current === 0}
                className={cn(btnSecondary, '!h-10 px-3')}
              >
                Previous
              </button>
              <span className="min-w-16 text-center text-ink-soft">
                {current + 1} / {pages}
              </span>
              <button
                type="button"
                onClick={() => setPage(current + 1)}
                disabled={current >= pages - 1}
                className={cn(btnSecondary, '!h-10 px-3')}
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}

      <OrderDetailDrawer
        order={selected}
        today={today}
        cancellation={selected ? cancellations[selected.id] : undefined}
        request={selected ? requests[selected.id] : undefined}
        deciding={selected !== null && deciding === requests[selected.id]?.id}
        payments={selected ? (payments[selected.id] ?? []) : []}
        saving={selected !== null && saving === selected.id}
        notice={selectedId ? toast : null}
        onDismissNotice={dismissToast}
        onClose={closeDrawer}
        onChangeStatus={requestStatus}
        onApprove={(order, request) => setApproveTarget({ order, request })}
        onReject={(order, request, note) => void decide(order, request, false, note)}
        onPaymentChanged={paymentChanged}
        onRefunded={refundDone}
      />

      <ConfirmDialog
        open={approveTarget !== null}
        title={`Approve cancellation of ${approveTarget ? orderLabel(approveTarget.order) : 'order'}?`}
        message={
          approveTarget && isPaidOnline(approveTarget.order)
            ? 'The order will be cancelled and its stock returned. The customer paid online, so you must also refund the payment afterwards. This cannot be undone.'
            : 'The order will be cancelled and its stock returned. This cannot be undone.'
        }
        confirmLabel="Approve and cancel"
        cancelLabel="Go back"
        danger
        busy={deciding !== null}
        onConfirm={() => {
          const target = approveTarget
          setApproveTarget(null)
          if (target) void decide(target.order, target.request, true)
        }}
        onCancel={() => setApproveTarget(null)}
      />

      <ConfirmDialog
        open={cancelTarget !== null}
        title={`Cancel order${cancelTarget ? ` ${orderLabel(cancelTarget)}` : ''}?`}
        message={
          cancelTarget && isPaidOnline(cancelTarget)
            ? 'Stock will be returned. The customer paid online, so you must also refund the payment afterwards. This cannot be undone.'
            : 'Stock will be returned. This cannot be undone.'
        }
        confirmLabel="Cancel order"
        cancelLabel="Keep order"
        danger
        busy={saving === cancelTarget?.id}
        onConfirm={() => {
          const target = cancelTarget
          setCancelTarget(null)
          if (target) void changeStatus(target, 'cancelled')
        }}
        onCancel={() => setCancelTarget(null)}
      />

      {!selectedId && toast && <Toast toast={toast} onClose={dismissToast} />}
    </main>
  )
}
