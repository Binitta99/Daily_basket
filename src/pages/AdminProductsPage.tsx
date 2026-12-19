import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { cn } from '../lib/cn'
import StockPanel from '../components/StockPanel'
import ConfirmDialog from '../components/ConfirmDialog'
import Drawer from '../components/admin/Drawer'
import ProductForm from '../components/admin/ProductForm'
import ProductThumb from '../components/admin/ProductThumb'
import StockBadge from '../components/admin/StockBadge'
import Toast, { type ToastMessage } from '../components/admin/Toast'
import {
  AlertTriangleIcon,
  BoxIcon,
  EditIcon,
  LayersIcon,
  PlusIcon,
  SearchIcon,
  TrashIcon
} from '../components/admin/icons'
import {
  LOW_STOCK_THRESHOLD,
  btnPrimary,
  btnSecondary,
  controlClass,
  type ProductFormState
} from '../components/admin/shared'
import type { Category, Product, Unit } from '../types'

const empty: ProductFormState = {
  name: '',
  category_id: '',
  price: '',
  unit_value: '',
  unit_type: ''
}

const MAX_UNIT_VALUE = 100000

type Filter = 'all' | 'low' | 'out'

const rupees = (n: number) =>
  `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

export default function AdminProductsPage() {
  const [products, setProducts] = useState<Product[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [units, setUnits] = useState<Unit[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [version, setVersion] = useState(0)

  const [form, setForm] = useState<ProductFormState>(empty)
  const [editing, setEditing] = useState<Product | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const [showStock, setShowStock] = useState(false)

  const [toDelete, setToDelete] = useState<Product | null>(null)
  const [deleting, setDeleting] = useState(false)

  const [toast, setToast] = useState<ToastMessage | null>(null)

  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [filter, setFilter] = useState<Filter>('all')

  const notify = useCallback((text: string, tone: ToastMessage['tone'] = 'success') => {
    setToast({ id: Date.now(), text, tone })
  }, [])
  const dismissToast = useCallback(() => setToast(null), [])

  useEffect(() => {
    async function load() {
      const [p, c, u] = await Promise.all([
        supabase.from('products').select('*').order('name'),
        supabase.from('categories').select('*').order('sort_order'),
        supabase.from('units').select('*').order('sort_order')
      ])

      if (p.error || c.error) {
        setLoadError('Could not load products. Check your connection and try again.')
      } else if (u.error) {
        setLoadError(`Could not load units: ${u.error.message}`)
      } else if (!u.data?.length) {
        setLoadError('No units found. Run 005_product_units.sql in Supabase.')
      } else {
        setLoadError('')
      }

      setProducts((p.data ?? []) as Product[])
      setCategories((c.data ?? []) as Category[])
      setUnits(((u.data ?? []) as Unit[]).filter(x => x.is_active !== false))
      setLoading(false)
    }

    void load()
  }, [version])

  function reset() {
    setForm(empty)
    setEditing(null)
    setFile(null)
    setFormError('')
  }

  function openAdd() {
    reset()
    setFormOpen(true)
  }

  function closeForm() {
    if (saving) return
    setFormOpen(false)
    reset()
  }

  function edit(p: Product) {
    setEditing(p)
    setFile(null)

    setForm({
      name: p.name,
      category_id: p.category_id ?? '',
      price: String(p.price),
      unit_value: p.unit_value != null ? String(p.unit_value) : '',
      unit_type: p.unit_type ?? ''
    })

    setFormError(
      p.unit_type == null
        ? `"${p.unit}" is an old free-text unit. Enter the quantity and choose a unit, then save.`
        : ''
    )
    setFormOpen(true)
  }

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()

    const unit = units.find(u => u.code === form.unit_type)
    const unitValue = Number(form.unit_value)

    if (!unit) {
      setFormError('Please choose a unit from the list.')
      return
    }

    if (
      !/^\d+(\.\d{1,3})?$/.test(form.unit_value) ||
      !Number.isFinite(unitValue) ||
      unitValue <= 0 ||
      unitValue > MAX_UNIT_VALUE
    ) {
      setFormError(`Unit quantity must be a number greater than 0 (max ${MAX_UNIT_VALUE}).`)
      return
    }

    if (!unit.allow_decimal && !Number.isInteger(unitValue)) {
      setFormError(`Quantity for ${unit.label} must be a whole number.`)
      return
    }

    setSaving(true)
    setFormError('')

    let image_url = editing?.image_url ?? null

    if (file) {
      const path = `${crypto.randomUUID()}.${file.name.split('.').pop()}`

      const upload = await supabase.storage.from('Daily Basket').upload(path, file)

      if (upload.error) {
        setFormError(`Image upload failed: ${upload.error.message}`)
        setSaving(false)
        return
      }

      image_url = supabase.storage.from('Daily Basket').getPublicUrl(path).data.publicUrl
    }

    // Stock is managed separately through the Update stock panel.
    const row = {
      name: form.name.trim(),
      category_id: form.category_id,
      price: Number(form.price),
      // `unit` text (e.g. "500 ml") is built by the database from these two
      unit_value: unitValue,
      unit_type: form.unit_type,
      image_url
    }

    const wasEditing = !!editing

    const query = editing
      ? supabase.from('products').update(row).eq('id', editing.id)
      : supabase.from('products').insert(row)

    const { data, error } = await query.select()

    setSaving(false)

    if (error || !data?.length) {
      if (error?.code === '23505' && error.message.includes('products_name_key')) {
        setFormError('Product already exists. Please enter a different product.')
      } else {
        setFormError(error?.message ?? 'Not saved. Are you an admin?')
      }
      return
    }

    setFormOpen(false)
    reset()
    notify(wasEditing ? 'Product updated.' : 'Product added.')
    setVersion(v => v + 1)
  }

  async function remove() {
    if (!toDelete) return
    const p = toDelete

    setDeleting(true)

    const { data, error } = await supabase
      .from('products')
      .delete()
      .eq('id', p.id)
      .select()

    setDeleting(false)
    setToDelete(null)

    if (error || !data?.length) {
      notify(error?.message ?? 'Not deleted. Are you an admin?', 'error')
      return
    }

    notify(`${p.name} deleted.`)
    setVersion(v => v + 1)
  }

  const categoryName = useMemo(
    () => new Map(categories.map(c => [c.id, c.name])),
    [categories]
  )

  const stats = useMemo(
    () => ({
      total: products.length,
      low: products.filter(p => p.stock > 0 && p.stock <= LOW_STOCK_THRESHOLD).length,
      out: products.filter(p => p.stock <= 0).length
    }),
    [products]
  )

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()

    return products.filter(p => {
      if (q && !p.name.toLowerCase().includes(q)) return false
      if (categoryFilter && p.category_id !== categoryFilter) return false
      if (filter === 'low' && !(p.stock > 0 && p.stock <= LOW_STOCK_THRESHOLD)) return false
      if (filter === 'out' && p.stock > 0) return false
      return true
    })
  }, [products, search, categoryFilter, filter])

  const filtering = !!search.trim() || !!categoryFilter || filter !== 'all'

  function clearFilters() {
    setSearch('')
    setCategoryFilter('')
    setFilter('all')
  }

  const statCards: { key: Filter; label: string; value: number; tone: string }[] = [
    { key: 'all', label: 'All products', value: stats.total, tone: 'text-ink' },
    { key: 'low', label: 'Low stock', value: stats.low, tone: 'text-amber-700' },
    { key: 'out', label: 'Out of stock', value: stats.out, tone: 'text-tomato-700' }
  ]

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:py-8">
      {/* Page header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Products</h1>
          <p className="mt-1 text-ink-soft">Manage your catalogue, prices and inventory.</p>
        </div>

        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => setShowStock(true)}
            className={cn(btnSecondary, 'flex-1 sm:flex-none')}
          >
            <LayersIcon className="size-[18px] text-leaf-700" />
            Update stock
          </button>
          <button
            type="button"
            onClick={openAdd}
            className={cn(btnPrimary, 'flex-1 sm:flex-none')}
          >
            <PlusIcon className="size-[18px]" />
            Add product
          </button>
        </div>
      </div>

      {loadError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-tomato-600/30 bg-tomato-600/10 px-4 py-3 text-sm font-medium text-tomato-700"
        >
          <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />
          <span className="flex-1">{loadError}</span>
          <button
            type="button"
            onClick={() => {
              setLoading(true)
              setVersion(v => v + 1)
            }}
            className="font-bold underline underline-offset-2"
          >
            Retry
          </button>
        </div>
      )}

      {/* Summary cards (tap to filter) */}
      <div className="grid grid-cols-3 gap-3">
        {statCards.map(s => (
          <button
            key={s.key}
            type="button"
            aria-pressed={filter === s.key}
            onClick={() => setFilter(s.key)}
            className={cn(
              'rounded-2xl border bg-white p-3.5 text-left shadow-sm transition-all sm:p-4',
              filter === s.key
                ? 'border-leaf-600 ring-2 ring-leaf-600/20'
                : 'border-line hover:border-field'
            )}
          >
            <span className="block text-xs font-semibold text-ink-soft sm:text-sm">{s.label}</span>
            <span className={cn('mt-1 block text-2xl font-bold tracking-tight sm:text-3xl', s.tone)}>
              {loading ? '–' : s.value}
            </span>
          </button>
        ))}
      </div>

      {/* Product list */}
      <section className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-line p-3.5 sm:flex-row sm:items-center sm:p-4">
          <div className="relative flex-1">
            <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-soft" />
            <input
              type="search"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search products"
              aria-label="Search products"
              className={cn(controlClass, 'pl-10')}
            />
          </div>

          <select
            value={categoryFilter}
            onChange={e => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className={cn(controlClass, 'sm:w-52')}
          >
            <option value="">All categories</option>
            {categories.map(c => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        {/* Column titles (desktop) */}
        <div className="hidden grid-cols-[minmax(0,2.4fr)_1fr_0.8fr_1.1fr_6.5rem] gap-4 border-b border-line bg-leaf-50 px-5 py-2.5 text-xs font-semibold uppercase tracking-wide text-ink-soft md:grid">
          <span>Product</span>
          <span>Category</span>
          <span>Price</span>
          <span>Stock</span>
          <span className="text-right">Actions</span>
        </div>

        <ul className="divide-y divide-line">
          {loading &&
            [0, 1, 2, 3].map(i => (
              <li key={i} className="flex animate-pulse items-center gap-3 px-4 py-4 sm:px-5">
                <span className="size-12 rounded-xl bg-leaf-100" />
                <span className="flex-1 space-y-2">
                  <span className="block h-4 w-1/3 rounded bg-leaf-100" />
                  <span className="block h-3 w-1/5 rounded bg-leaf-100" />
                </span>
              </li>
            ))}

          {!loading &&
            visible.map(p => {
              const cat = p.category_id ? categoryName.get(p.category_id) : undefined

              return (
                <li
                  key={p.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2.5 px-4 py-3.5 transition-colors hover:bg-leaf-50/60 sm:px-5 md:grid-cols-[minmax(0,2.4fr)_1fr_0.8fr_1.1fr_6.5rem]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <ProductThumb src={p.image_url} name={p.name} className="size-12" />
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{p.name}</p>
                      <p className="text-sm text-ink-soft">{p.unit}</p>
                    </div>
                  </div>

                  <span className="hidden truncate text-sm text-ink-soft md:block">
                    {cat ?? '—'}
                  </span>
                  <span className="hidden font-semibold md:block">{rupees(p.price)}</span>
                  <span className="hidden md:block">
                    <StockBadge stock={p.stock} />
                  </span>

                  <div className="flex items-center justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => edit(p)}
                      aria-label={`Edit ${p.name}`}
                      title="Edit"
                      className="inline-flex h-10 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold text-leaf-700 transition-colors hover:bg-leaf-100"
                    >
                      <EditIcon className="size-4" />
                      <span className="hidden sm:inline">Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setToDelete(p)}
                      aria-label={`Delete ${p.name}`}
                      title="Delete"
                      className="inline-flex size-10 items-center justify-center rounded-lg text-ink-soft transition-colors hover:bg-tomato-600/10 hover:text-tomato-700"
                    >
                      <TrashIcon className="size-4" />
                    </button>
                  </div>

                  {/* Mobile summary line */}
                  <div className="col-span-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 md:hidden">
                    <span className="font-semibold">{rupees(p.price)}</span>
                    <StockBadge stock={p.stock} />
                    {cat && <span className="text-sm text-ink-soft">{cat}</span>}
                  </div>
                </li>
              )
            })}

          {!loading && visible.length === 0 && (
            <li className="flex flex-col items-center gap-3 px-6 py-16 text-center">
              <span className="flex size-14 items-center justify-center rounded-full bg-leaf-100 text-leaf-700">
                <BoxIcon className="size-7" />
              </span>

              {filtering ? (
                <>
                  <p className="text-lg font-bold">No products found</p>
                  <p className="max-w-xs text-sm text-ink-soft">
                    Nothing matches your search or filters.
                  </p>
                  <button type="button" onClick={clearFilters} className={cn(btnSecondary, 'mt-1')}>
                    Clear filters
                  </button>
                </>
              ) : (
                <>
                  <p className="text-lg font-bold">No products yet</p>
                  <p className="max-w-xs text-sm text-ink-soft">
                    Add your first product to start selling.
                  </p>
                  <button type="button" onClick={openAdd} className={cn(btnPrimary, 'mt-1')}>
                    <PlusIcon className="size-[18px]" />
                    Add product
                  </button>
                </>
              )}
            </li>
          )}
        </ul>

        {!loading && visible.length > 0 && (
          <p className="border-t border-line bg-leaf-50 px-5 py-2.5 text-xs font-medium text-ink-soft">
            Showing {visible.length} of {products.length} product{products.length === 1 ? '' : 's'}
          </p>
        )}
      </section>

      {/* Add / edit product */}
      <Drawer
        open={formOpen}
        onClose={closeForm}
        title={editing ? 'Edit product' : 'Add product'}
        subtitle={editing ? editing.name : 'Fill in the details to list a new product.'}
      >
        {formOpen && (
          <ProductForm
            form={form}
            setForm={setForm}
            categories={categories}
            units={units}
            file={file}
            onFileChange={setFile}
            existingImage={editing?.image_url ?? null}
            editing={!!editing}
            saving={saving}
            error={formError}
            onError={setFormError}
            onSubmit={e => void save(e)}
            onCancel={closeForm}
          />
        )}
      </Drawer>

      {/* Update stock */}
      <Drawer
        open={showStock}
        onClose={() => setShowStock(false)}
        title="Update stock"
        subtitle="Add or reduce inventory for a product."
      >
        {showStock && <StockPanel onChanged={() => setVersion(v => v + 1)} />}
      </Drawer>

      <ConfirmDialog
        open={!!toDelete}
        danger
        busy={deleting}
        title="Delete this product?"
        message={`“${toDelete?.name ?? ''}” will be removed from your catalogue. This can't be undone.`}
        confirmLabel="Delete"
        cancelLabel="Keep it"
        onConfirm={() => void remove()}
        onCancel={() => setToDelete(null)}
      />

      {toast && <Toast toast={toast} onClose={dismissToast} />}
    </main>
  )
}
