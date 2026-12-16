import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { useCart } from '../lib/useCart'
import { supabase } from '../lib/supabase'

const control = 'h-11 w-full rounded-xl border border-field bg-white px-3'

export default function CheckoutPage() {
  const { displayName } = useAuth()
  const { items, total, refresh } = useCart()
  const [name, setName] = useState(displayName)
  const [phone, setPhone] = useState('')
  const [address, setAddress] = useState('')
  const [slot, setSlot] = useState('morning')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [placed, setPlaced] = useState(false)

  // Sends only the delivery details. The database reads the cart,
  // checks stock, creates the order, reduces stock and empties the cart.
  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { error } = await supabase.rpc('place_order', {
      p_name: name.trim(),
      p_phone: phone.trim(),
      p_address: address.trim(),
      p_slot: slot,
      p_payment: 'cod',
    })
    setBusy(false)
    if (error) {
      setError(error.message) // e.g. "Only 2 left of Milk"
      await refresh()
      return
    }
    await refresh() // the cart is now empty
    setPlaced(true)
  }

  if (placed) {
    return (
      <div className="flex flex-col items-center gap-4 p-8 text-center">
        <p className="text-lg font-medium">Order placed. Thank you!</p>
        <Link to="/" className="rounded-xl bg-green-600 px-5 py-3 text-white">Back to shop</Link>
      </div>
    )
  }

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 p-8 text-center">
        <p className="text-lg font-medium">Your cart is empty</p>
        <Link to="/" className="rounded-xl bg-green-600 px-5 py-3 text-white">Start shopping</Link>
      </div>
    )
  }

  return (
    <main className="mx-auto max-w-md space-y-4 p-4">
      <h1 className="text-xl font-semibold">Checkout</h1>
      <form onSubmit={submit} className="space-y-3">
        <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" aria-label="Full name" className={control} />
        <input required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone" aria-label="Phone" className={control} />
        <textarea required value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Delivery address" aria-label="Delivery address" className="min-h-24 w-full rounded-xl border border-field bg-white p-3" />
        <select value={slot} onChange={(e) => setSlot(e.target.value)} aria-label="Delivery slot" className={control}>
          <option value="morning">Morning</option>
          <option value="evening">Evening</option>
        </select>
        <p className="text-sm text-ink-soft">Payment: cash on delivery</p>
        <p className="font-semibold">Total: ₹{total.toFixed(2)}</p>
        {error && <p role="alert" className="text-tomato-700">{error}</p>}
        <button type="submit" disabled={busy} className="btn-primary w-full">
          {busy ? 'Placing order…' : 'Place order'}
        </button>
      </form>
    </main>
  )
}