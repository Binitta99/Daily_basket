import { Link, useSearchParams } from 'react-router-dom'
import { ProductCard } from '../components/ProductCard'
import { useCatalog } from '../lib/useCatalog'
import CartButton from '../components/CartButton'
const control = 'h-11 w-full rounded-xl border border-field bg-white px-3'

export default function ProductsPage() {
  const { categories, products, loading, error } = useCatalog()
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const category = params.get('category') ?? ''
  const max = params.get('max') ?? ''
  const sort = params.get('sort') ?? 'name'

  // Filters live in the URL, so Back and refresh keep them
  function update(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  const visible = products
    .filter((p) => p.name.toLowerCase().includes(q.toLowerCase()))
    .filter((p) => !category || p.category_id === category)
    .filter((p) => !max || p.price <= Number(max))
    .sort((a, b) =>
      sort === 'low' ? a.price - b.price : sort === 'high' ? b.price - a.price : a.name.localeCompare(b.name),
    )

  return (
    <div className="min-h-svh bg-leaf-50">
      <main className="mx-auto max-w-5xl space-y-4 p-4">
      <div className="flex items-center justify-between">
  <Link to="/" className="link inline-flex min-h-11 items-center">← Home</Link>
  <CartButton />
</div>
        <h1 className="text-2xl font-bold">Products</h1>

        <input type="search" value={q} onChange={(e) => update('q', e.target.value)} placeholder="Search products" aria-label="Search products" className={control} />

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <select aria-label="Category" value={category} onChange={(e) => update('category', e.target.value)} className={control}>
            <option value="">All categories</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select aria-label="Price" value={max} onChange={(e) => update('max', e.target.value)} className={control}>
            <option value="">Any price</option>
            <option value="40">Up to ₹40</option>
            <option value="70">Up to ₹70</option>
            <option value="150">Up to ₹150</option>
          </select>
          <select aria-label="Sort" value={sort} onChange={(e) => update('sort', e.target.value)} className={control}>
            <option value="name">Name A–Z</option>
            <option value="low">Price: low to high</option>
            <option value="high">Price: high to low</option>
          </select>
        </div>

        {error && <p role="alert" className="text-tomato-700">{error}</p>}
        {loading && <p>Loading…</p>}
        {!loading && !error && visible.length === 0 && <p>No products match.</p>}

        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {visible.map((p) => <ProductCard key={p.id} product={p} />)}
        </ul>
      </main>
    </div>
  )
}
