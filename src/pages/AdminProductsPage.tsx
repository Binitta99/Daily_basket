import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../auth/useAuth'
import { supabase } from '../lib/supabase'
import type { Category, Product } from '../auth/types'

const control = 'h-11 w-full rounded-xl border border-field bg-white px-3'
const empty = { name: '', category_id: '', price: '', unit: '', stock: '' }

// Storage bucket and folder where product images are uploaded.
// The bucket must be PUBLIC so the generated image URL opens in the browser.
const BUCKET = 'Daily Basket'
const FOLDER = 'products'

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
    setSaving(true)
    setMessage('')

    const name = form.name.trim()

    // Product already exists -> do not add it again
    if (!editing) {
      const { data: found } = await supabase.from('products').select('id').ilike('name', name).limit(1)
      if (found?.length) {
        setMessage(`"${name}" already exists. Use Edit to change it.`)
        setSaving(false)
        return
      }
    }

    // 1. Generate the image URL in the frontend and upload the file to that path.
    //    The SAME url is saved in products.image_url below.
    let image_url = editing?.image_url ?? null
    let uploadedPath: string | null = null
    if (file) {
      const ext = file.name.split('.').pop()?.toLowerCase() || 'png'
      uploadedPath = `${FOLDER}/${crypto.randomUUID()}.${ext}`
      image_url = supabase.storage.from(BUCKET).getPublicUrl(uploadedPath).data.publicUrl
      const upload = await supabase.storage.from(BUCKET).upload(uploadedPath, file, {
        contentType: file.type,
      })
      if (upload.error) {
        setMessage(`Image upload failed: ${upload.error.message}`)
        setSaving(false)
        return
      }
    }

    // 2. Send the product (with that image_url) to the products table.
    const row = {
      name,
      category_id: form.category_id,
      price: Number(form.price),
      unit: form.unit.trim(),
      stock: Number(form.stock),
      image_url,
    }
    const query = editing
      ? supabase.from('products').update(row).eq('id', editing.id)
      : supabase.from('products').insert(row)
    const { data, error } = await query.select()
    setSaving(false)

    // With Row Level Security, a blocked update returns no rows and no error
    if (error || !data?.length) {
      // Product was not saved, so remove the image we just uploaded
      if (uploadedPath) await supabase.storage.from(BUCKET).remove([uploadedPath])
      return setMessage(error?.message ?? 'Not saved. Are you an admin?')
    }
    reset()
    formElement.reset()
    setMessage('Saved.')
    setVersion((v) => v + 1)
  }

  function edit(p: Product) {
    setEditing(p)
    setFile(null)
    setForm({ name: p.name, category_id: p.category_id ?? '', price: String(p.price), unit: p.unit, stock: String(p.stock) })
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
        <button type="button" onClick={() => void signOut()} className="link h-11">Log out</button>
        <h1 className="text-2xl font-bold">Manage products</h1>

        <form onSubmit={save} className="grid gap-3 rounded-2xl border border-line bg-white p-4 sm:grid-cols-2">
          <input required aria-label="Name" placeholder="Name" value={form.name} onChange={set('name')} className={control} />
          <select required aria-label="Category" value={form.category_id} onChange={set('category_id')} className={control}>
            <option value="">Choose category</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <input required type="number" min="0" step="0.01" aria-label="Price" placeholder="Price (₹)" value={form.price} onChange={set('price')} className={control} />
          <input required aria-label="Unit" placeholder="Unit (500 ml, 1 kg)" value={form.unit} onChange={set('unit')} className={control} />
          <input required type="number" min="0" step="1" aria-label="Stock" placeholder="Stock count" value={form.stock} onChange={set('stock')} className={control} />
          <input key={editing?.id ?? 'new'} type="file" accept="image/*" aria-label="Product image" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="h-11 w-full py-2" />
          <button type="submit" disabled={saving} className="btn-primary">
            {saving ? 'Uploading…' : editing ? 'Update product' : 'Upload product'}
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
