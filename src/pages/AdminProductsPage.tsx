import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import StockPanel from '../components/StockPanel'
import type { Category, Product, Unit } from '../types'

const control =
  'h-11 w-full rounded-xl border border-field bg-white px-3'

const empty = {
  name: '',
  category_id: '',
  price: '',
  unit_value: '',
  unit_type: ''
}

const MAX_UNIT_VALUE = 100000

/** Keeps digits and one decimal point only (max 3 decimals). */
function cleanNumber(raw: string, allowDecimal: boolean): string {
  let s = raw.replace(/[^0-9.]/g, '')
  const dot = s.indexOf('.')

  if (dot !== -1) {
    s = s.slice(0, dot + 1) + s.slice(dot + 1).replace(/\./g, '')
  }

  if (!allowDecimal) return s.replace(/\./g, '').slice(0, 6)

  const [whole, frac] = s.split('.')
  return frac === undefined ? whole.slice(0, 6) : `${whole.slice(0, 6)}.${frac.slice(0, 3)}`
}

export default function AdminProductsPage() {
  const [products, setProducts] = useState<Product[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [units, setUnits] = useState<Unit[]>([])
  const [form, setForm] = useState(empty)
  const [editing, setEditing] = useState<Product | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const [version, setVersion] = useState(0)
  const [showStock, setShowStock] = useState(false)

  useEffect(() => {
    async function load() {
      const [p, c, u] = await Promise.all([
        supabase.from('products').select('*').order('name'),
        supabase.from('categories').select('*').order('sort_order'),
        supabase.from('units').select('*').order('sort_order')
      ])

      if (p.error || c.error) {
        setMessage('Could not load products.')
      } else if (u.error) {
        setMessage(`Could not load units: ${u.error.message}`)
      } else if (!u.data?.length) {
        setMessage('No units found. Run 005_product_units.sql in Supabase.')
      }

      setProducts((p.data ?? []) as Product[])
      setCategories((c.data ?? []) as Category[])
      setUnits(
        ((u.data ?? []) as Unit[]).filter(x => x.is_active !== false)
      )
    }

    void load()
  }, [version])

  function reset() {
    setForm(empty)
    setEditing(null)
    setFile(null)
  }

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()

    const formElement = e.currentTarget

    const unit = units.find(u => u.code === form.unit_type)
    const unitValue = Number(form.unit_value)

    if (!unit) {
      setMessage('Please choose a unit from the list.')
      return
    }

    if (
      !/^\d+(\.\d{1,3})?$/.test(form.unit_value) ||
      !Number.isFinite(unitValue) ||
      unitValue <= 0 ||
      unitValue > MAX_UNIT_VALUE
    ) {
      setMessage(
        `Unit quantity must be a number greater than 0 (max ${MAX_UNIT_VALUE}).`
      )
      return
    }

    if (!unit.allow_decimal && !Number.isInteger(unitValue)) {
      setMessage(`Quantity for ${unit.label} must be a whole number.`)
      return
    }

    setSaving(true)
    setMessage('')

    let image_url = editing?.image_url ?? null

    if (file) {
      const path = `${crypto.randomUUID()}.${file.name.split('.').pop()}`

      const upload = await supabase.storage
        .from('Daily Basket')
        .upload(path, file)

      if (upload.error) {
        setMessage(`Image upload failed: ${upload.error.message}`)
        setSaving(false)
        return
      }

      image_url = supabase.storage
        .from('Daily Basket')
        .getPublicUrl(path).data.publicUrl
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

    const query = editing
      ? supabase.from('products').update(row).eq('id', editing.id)
      : supabase.from('products').insert(row)

    const { data, error } = await query.select()

    setSaving(false)

   if (error || !data?.length) {

  if (error?.code === '23505' &&
      error.message.includes('products_name_key')) {

    setMessage('Product already exists. Please enter a different product.')

  } else {
    setMessage(error?.message ?? 'Not saved. Are you an admin?')
  }

  return
}
    reset()
    formElement.reset()
    setMessage('Saved.')
    setVersion(v => v + 1)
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

    if (p.unit_type == null) {
      setMessage(
        `"${p.unit}" is an old free-text unit. Enter the quantity and choose a unit, then save.`
      )
    }

    window.scrollTo({ top: 0 })
  }

  async function remove(p: Product) {
    if (!window.confirm(`Delete ${p.name}?`)) return

    const { data, error } = await supabase
      .from('products')
      .delete()
      .eq('id', p.id)
      .select()

    if (error || !data?.length) {
      setMessage(error?.message ?? 'Not deleted. Are you an admin?')
      return
    }

    if (editing?.id === p.id) reset()

    setMessage('Deleted.')
    setVersion(v => v + 1)
  }

  const selectedUnit = units.find(u => u.code === form.unit_type)

  const set = (key: 'name' | 'category_id' | 'price') =>
    (e: { target: { value: string } }) => {
      setForm({ ...form, [key]: e.target.value })
    }

  return (
    <div>
      <main className="mx-auto max-w-3xl space-y-4 p-4">
        <h1 className="text-2xl font-bold">Manage products</h1>

        <div className="sm:w-1/2">
          <button
            type="button"
            onClick={() => setShowStock(s => !s)}
            className="btn-primary w-full"
          >
            {showStock ? 'Close stock update' : 'Update stock'}
          </button>
        </div>

        {showStock && (
          <StockPanel onChanged={() => setVersion(v => v + 1)} />
        )}

        <form
          onSubmit={save}
          className="grid gap-3 rounded-2xl border border-line bg-white p-4 sm:grid-cols-2"
        >
          <input
            required
            aria-label="Name"
            placeholder="Name"
            value={form.name}
            onChange={set('name')}
            className={control}
          />

          <select
            required
            aria-label="Category"
            value={form.category_id}
            onChange={set('category_id')}
            className={control}
          >
            <option value="">Choose category</option>

            {categories.map(c => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <input
            required
            type="number"
            min="0"
            step="0.01"
            aria-label="Price"
            placeholder="Price (₹)"
            value={form.price}
            onChange={set('price')}
            className={control}
          />

          <div className="grid grid-cols-[minmax(0,1fr)_7.5rem] gap-2">
            <input
              required
              type="text"
              inputMode={selectedUnit?.allow_decimal === false ? 'numeric' : 'decimal'}
              pattern="[0-9]*\.?[0-9]*"
              autoComplete="off"
              aria-label="Unit quantity"
              placeholder="Qty (e.g. 500)"
              value={form.unit_value}
              onChange={e =>
                setForm({
                  ...form,
                  unit_value: cleanNumber(
                    e.target.value,
                    selectedUnit?.allow_decimal ?? true
                  )
                })
              }
              className={control}
            />

            <select
              required
              aria-label="Unit"
              value={form.unit_type}
              onChange={e => {
                const next = units.find(u => u.code === e.target.value)

                setForm({
                  ...form,
                  unit_type: e.target.value,
                  unit_value: cleanNumber(
                    form.unit_value,
                    next?.allow_decimal ?? true
                  )
                })
              }}
              className={control}
            >
              <option value="">Unit</option>

              {units.map(u => (
                <option key={u.code} value={u.code}>
                  {u.label}
                </option>
              ))}
            </select>
          </div>

          <input
            key={editing?.id ?? 'new'}
            type="file"
            accept="image/*"
            aria-label="Product image"
            onChange={e => setFile(e.target.files?.[0] ?? null)}
            className="h-11 w-full py-2"
          />

          <button
            type="submit"
            disabled={saving}
            className="btn-primary h-12 w-full"
          >
            {saving
              ? 'Saving…'
              : editing
                ? 'Update product'
                : 'Add product'}
          </button>

          {editing && (
            <button
              type="button"
              onClick={reset}
              className="h-12 font-semibold"
            >
              Cancel
            </button>
          )}
        </form>

        {message && (
          <p role="status">{message}</p>
        )}

        <ul className="space-y-2">
          {products.map(p => (
            <li
              key={p.id}
              className="flex items-center gap-3 rounded-2xl border border-line bg-white p-3"
            >
              {p.image_url && (
                <img
                  src={p.image_url}
                  alt=""
                  className="size-12 rounded-lg object-cover"
                />
              )}

              <div className="flex-1">
                <p className="font-semibold">{p.name}</p>

                <p className="text-sm text-ink-soft">
                  ₹{p.price} · {p.unit} · Stock {p.stock}
                </p>
              </div>

              <button
                type="button"
                onClick={() => edit(p)}
                className="link h-11 px-2"
              >
                Edit
              </button>

              <button
                type="button"
                onClick={() => void remove(p)}
                className="h-11 px-2 font-semibold text-tomato-700"
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
      </main>
    </div>
  )
}
