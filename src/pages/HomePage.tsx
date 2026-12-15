import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { Logo } from '../components/Logo'
import { ProductCard } from '../components/ProductCard'
import { useCatalog } from '../lib/useCatalog'
import CartButton from '../components/CartButton'
export default function HomePage() {
  const { signOut, isAdmin } = useAuth()
  const { categories, products, loading, error } = useCatalog()
  const [search, setSearch] = useState('')
  const navigate = useNavigate()

  function handleSearch(e: FormEvent) {
    e.preventDefault()
    navigate(`/products?q=${encodeURIComponent(search.trim())}`)
  }

  return (
    <div className="min-h-svh bg-leaf-50">

<header className="grid grid-cols-[1fr_auto_1fr] items-center px-4 py-3">
  <div />
  <Logo />
  <div className="flex items-center justify-end gap-3">
    <CartButton />
    <button type="button" onClick={signOut}>Log out</button>
  </div>
</header>

      <main className="mx-auto max-w-5xl space-y-6 p-4">
        {isAdmin && <Link to="/admin/products" className="btn-primary">Manage products</Link>}
        <form onSubmit={handleSearch} role="search">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search products"
            aria-label="Search products"
            className="h-12 w-full rounded-xl border border-field bg-white px-4"
          />
        </form>
       <div className="mb-4 flex justify-end">
        
          </div>
        <section className="rounded-2xl bg-forest-900 p-6 text-white">
          <p className="text-2xl font-bold">Fresh every morning</p>
          <p className="mt-1 text-white/80">Order milk and bread for your delivery slot.</p>
        </section>
       

{/* your existing hero banner below */}
        {error && <p role="alert" className="text-tomato-700">{error}</p>}
        {loading && <p>Loading…</p>}

        <nav aria-label="Categories" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {categories.map((c) => (
            <Link key={c.id} to={`/products?category=${c.id}`} className="grid min-h-20 place-items-center rounded-2xl border border-line bg-white p-3 text-center font-semibold">
              {c.name}
            </Link>
          ))}
        </nav>

        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold">Popular items</h2>
          <Link to="/products" className="link">See all</Link>
        </div>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {products.slice(0, 4).map((p) => <ProductCard key={p.id} product={p} />)}
        </ul>
      </main>
    </div>
  )
}
