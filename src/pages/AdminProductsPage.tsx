import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../auth/useAuth'
import { supabase } from '../lib/supabase'
import type { Category, Product } from '../types'

import { Logo } from '../components/Logo'
const control = 'h-11 w-full rounded-xl border border-field bg-white px-3'
const UNITS = ['g', 'kg', 'ml', 'L', 'pcs', 'pack', 'dozen']
const empty = { name: '', category_id: '', price: '', unitQty: '', unitType: 'kg', stock: '' }

export default function AdminProductsPage() {
  const { signOut } = useAuth()
  const [products, setProducts] = useState<Product[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [form, setForm] = useState(empty)
  const [editing, setEditing] = useState<Product | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const [version, setVersion] = useState(0) // bump to reload the list

  useEffect(() => {
    async function load() {
      const [p, c] = await Promise.all([
        supabase.from('products').select('*').order('name'),
        supabase.from('categories').select('*').order('sort_order'),
      ])
      if (p.error || c.error) setMessage('Could not load products.')
      setProducts((p.data ?? []) as Product[])
      setCategories((c.data ?? []) as Category[])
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
    setMessage('')

    // One product per name: a second "Banana" is refused
    const name = form.name.trim()
    const duplicate = products.some(
      (p) => p.id !== editing?.id && p.name.trim().toLowerCase() === name.toLowerCase(),
    )
    if (duplicate) {
      setMessage(`${name} already exists. Click Edit on it to add stock.`)
      return
    }

    // When editing, the number typed is ADDED to the current stock
    const unit = `${Number(form.unitQty)} ${form.unitType}`
    const typed = Number(form.stock)
    const stock = editing ? editing.stock + typed : typed
    if (stock < 0) {
      setMessage('Stock cannot go below 0.')
      return
    }

    setSaving(true)

    let image_url = editing?.image_url ?? null
    if (file) {
      const path = `${crypto.randomUUID()}.${file.name.split('.').pop()}`
      const upload = await supabase.storage.from('product-images').upload(path, file)
      if (upload.error) {
        setMessage(`Image upload failed: ${upload.error.message}`)
        setSaving(false)
        return
      }
      image_url = supabase.storage.from('product-images').getPublicUrl(path).data.publicUrl
    }

    const row = {
      name,
      category_id: form.category_id,
      price: Number(form.price),
      unit,
      stock,
      image_url,
    }
    const query = editing
      ? supabase.from('products').update(row).eq('id', editing.id)
      : supabase.from('products').insert(row)
    const { data, error } = await query.select()
    setSaving(false)

    if (error?.code === '23505') return setMessage(`${name} already exists. Click Edit on it to add stock.`)
    // With Row Level Security, a blocked update returns no rows and no error
    if (error || !data?.length) return setMessage(error?.message ?? 'Not saved. Are you an admin?')
    const wasEditing = Boolean(editing)
    reset()
    formElement.reset()
    setMessage(wasEditing ? `Saved. Stock is now ${stock}.` : 'Saved.')
    setVersion((v) => v + 1)
  }

  function edit(p: Product) {
    setEditing(p)
    setFile(null)
    // Stock starts at 0 because the number typed is added to the current stock
    const m = p.unit.match(/^([\d.]+)\s*(.+)$/)
    setForm({
      name: p.name,
      category_id: p.category_id ?? '',
      price: String(p.price),
      unitQty: m?.[1] ?? '',
      unitType: UNITS.find((u) => u.toLowerCase() === m?.[2]?.toLowerCase()) ?? 'kg',
      stock: '0',
    })
    window.scrollTo({ top: 0 })
  }

  async function remove(p: Product) {
    if (!window.confirm(`Delete ${p.name}?`)) return
    const { data, error } = await supabase.from('products').delete().eq('id', p.id).select()
    if (error || !data?.length) return setMessage(error?.message ?? 'Not deleted. Are you an admin?')
    if (editing?.id === p.id) reset()
    setMessage('Deleted.')
    setVersion((v) => v + 1)
  }

  const set = (key: keyof typeof empty) => (e: { target: { value: string } }) =>
    setForm({ ...form, [key]: e.target.value })

  return (
    <div className="min-h-svh bg-leaf-50">
      <main className="mx-auto max-w-3xl space-y-4 p-4">
      <header className="grid grid-cols-[1fr_auto_1fr] items-center px-4 py-3">
        <div />
        <Logo />
        <div className="flex items-center justify-end gap-3">
         
          <button type="button" onClick={signOut}>Log out</button>
        </div>
      </header>
        <h1 className="text-2xl font-bold">Manage products</h1>

        <form onSubmit={save} className="grid gap-3 rounded-2xl border border-line bg-white p-4 sm:grid-cols-2">
          {editing && (
            <p className="text-sm text-ink-soft sm:col-span-2">
              Editing {editing.name}. Current stock: {editing.stock}. The number you enter below is added to it.
            </p>
          )}
          <input required aria-label="Name" placeholder="Name" value={form.name} onChange={set('name')} className={control} />
          <select required aria-label="Category" value={form.category_id} onChange={set('category_id')} className={control}>
            <option value="">Choose category</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <input required type="number" min="0" step="0.01" aria-label="Price" placeholder="Price (₹)" value={form.price} onChange={set('price')} className={control} />
          <div className="flex gap-2">
            <input required type="number" min="0.01" step="any" aria-label="Unit quantity" placeholder="Qty" value={form.unitQty} onChange={set('unitQty')} className={control} />
            <select aria-label="Unit type" value={form.unitType} onChange={set('unitType')} className={control}>
              {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
            </select>
          </div>
          <input
            required
            type="number"
            min={editing ? -editing.stock : 0}
            step="1"
            aria-label={editing ? 'Stock to add' : 'Stock count'}
            placeholder={editing ? 'Stock to add' : 'Stock count'}
            value={form.stock}
            onChange={set('stock')}
            className={control}
          />
          <input key={editing?.id ?? 'new'} type="file" accept="image/*" aria-label="Product image" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="h-11 w-full py-2" />
          <button type="submit" disabled={saving} className="btn-primary">
            {saving ? 'Saving…' : editing ? 'Update product' : 'Add product'}
          </button>
          {editing && <button type="button" onClick={reset} className="h-12 font-semibold">Cancel</button>}
        </form>

        {message && <p role="status">{message}</p>}

        <ul className="space-y-2">
          {products.map((p) => (
            <li key={p.id} className="flex items-center gap-3 rounded-2xl border border-line bg-white p-3">
              {p.image_url && <img src={p.image_url} alt="" className="size-12 rounded-lg object-cover" />}
              <div className="flex-1">
                <p className="font-semibold">{p.name}</p>
                <p className="text-sm text-ink-soft">₹{p.price} · {p.unit} · Stock {p.stock}</p>
              </div>
              <button type="button" onClick={() => edit(p)} className="link h-11 px-2">Edit</button>
              <button type="button" onClick={() => void remove(p)} className="h-11 px-2 font-semibold text-tomato-700">Delete</button>
            </li>
          ))}
        </ul>
      </main>
    </div>
  )
}
