import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { Product } from '../types'

const control = 'h-11 w-full rounded-xl border border-field bg-white px-3'

interface Movement {
  id: string
  change: number
  stock_after: number
  reason: string
  created_at: string
}

// Admin tool: search a product, add or reduce its stock, and see its history.
export default function StockPanel({ onChanged }: { onChanged: () => void }) {
  const [products, setProducts] = useState<Product[]>([])
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<Product | null>(null)
  const [history, setHistory] = useState<Movement[]>([])
  const [amount, setAmount] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    async function load() {
      const { data, error } = await supabase.from('products').select('*').order('name')
      if (error) setMessage('Could not load products.')
      setProducts((data ?? []) as Product[])
    }
    void load()
  }, [])

  // Load the last 10 changes for one product
  const loadHistory = useCallback(async (productId: string) => {
    const { data } = await supabase
      .from('stock_movements')
      .select('id, change, stock_after, reason, created_at')
      .eq('product_id', productId)
      .order('created_at', { ascending: false })
      .limit(10)
    setHistory((data ?? []) as Movement[])
  }, [])

  const visible = products.filter((p) => p.name.toLowerCase().includes(search.toLowerCase()))

  function choose(p: Product) {
    setSelected(p)
    setAmount('')
    setMessage('')
    void loadHistory(p.id)
  }

  // sign = 1 adds stock, sign = -1 reduces stock. The database does the maths.
  async function change(sign: 1 | -1) {
    const n = Math.floor(Number(amount))
    if (!selected || !Number.isFinite(n) || n <= 0) {
      setMessage('Enter a number greater than 0.')
      return
    }
    setBusy(true)
    setMessage('')
    const { data, error } = await supabase.rpc('adjust_stock', {
      p_product_id: selected.id,
      p_change: sign * n,
      p_reason: sign === 1 ? 'restock' : 'reduce',
    })
    setBusy(false)
    if (error) {
      setMessage(error.message)
      return
    }
    // The function returns a table, so take the first row
    const row = (data as { new_stock: number }[] | null)?.[0]
    if (!row) {
      setMessage('Stock was not updated.')
      return
    }
    const newStock = row.new_stock
    setProducts((list) => list.map((p) => (p.id === selected.id ? { ...p, stock: newStock } : p)))
    setSelected({ ...selected, stock: newStock })
    setAmount('')
    setMessage(`${selected.name}: stock is now ${newStock}.`)
    void loadHistory(selected.id)
    onChanged()
  }

  return (
    <section className="space-y-3 rounded-2xl border border-line bg-white p-4">
      <h2 className="text-xl font-bold">Update stock</h2>

      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search products"
        aria-label="Search products"
        className={control}
      />

      <ul className="max-h-60 space-y-1 overflow-y-auto">
        {visible.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              onClick={() => choose(p)}
              className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left ${
                selected?.id === p.id ? 'border-leaf-700 bg-leaf-50' : 'border-line'
              }`}
            >
              <span className="font-semibold">{p.name}</span>
              <span className="text-sm text-ink-soft">Stock {p.stock}</span>
            </button>
          </li>
        ))}
        {visible.length === 0 && <li className="text-sm text-ink-soft">No products match.</li>}
      </ul>

      {selected && (
        <div className="space-y-2 rounded-xl border border-line p-3">
          <p className="font-semibold">{selected.name}</p>
          <p>Current stock: <strong>{selected.stock}</strong></p>
          <input
            type="number"
            min="1"
            step="1"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Amount"
            aria-label="Amount"
            className={control}
          />
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={() => void change(1)} className="btn-primary flex-1">
              Add stock
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void change(-1)}
              className="h-12 flex-1 rounded-xl border border-line font-semibold text-tomato-700"
            >
              Reduce stock
            </button>
          </div>

          <h3 className="pt-2 font-semibold">History</h3>
          {history.length === 0 ? (
            <p className="text-sm text-ink-soft">No changes recorded yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-ink-soft">
                  <th className="py-1">Date</th>
                  <th>Type</th>
                  <th>Change</th>
                  <th>Stock after</th>
                </tr>
              </thead>
              <tbody>
                {history.map((m) => (
                  <tr key={m.id} className="border-t border-line">
                    <td className="py-1">{new Date(m.created_at).toLocaleString()}</td>
                    <td>{m.reason}</td>
                    <td className={m.change > 0 ? 'text-leaf-700' : 'text-tomato-700'}>
                      {m.change > 0 ? `+${m.change}` : m.change}
                    </td>
                    <td>{m.stock_after}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {message && <p role="status">{message}</p>}
    </section>
  )
}