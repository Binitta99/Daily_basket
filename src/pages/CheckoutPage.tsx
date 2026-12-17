import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import QuantityStepper from '../components/ui/QuantityStepper'
import { db } from '../lib/db'
import { removeFromCart, toCartItem } from '../lib/cart'
import { isNetworkError, queueOrder } from '../lib/offlineQueue'
import {
  addAddress,
  deleteAddress,
  listAddresses,
  placeOrder,
  SLOT_LABEL,
  type Address
} from '../lib/Orders'
import { useCart } from '../lib/useCart'
import type { CheckoutState } from '../types'

const control =
  'h-11 w-full rounded-xl border border-field bg-white px-3'

const row =
  'flex min-h-11 items-center gap-3 rounded-xl border border-line bg-white px-3 py-2'

/** Date and hour in India, since delivery rules use India time */
function indiaNow() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hour12: false
  }).formatToParts(new Date())

  const get = (type: string) =>
    parts.find(p => p.type === type)?.value ?? '00'

  const today = `${get('year')}-${get('month')}-${get('day')}`

  const tomorrow = new Date(
    new Date(`${today}T00:00:00Z`).getTime() + 86400000
  ).toISOString().slice(0, 10)

  return {
    today,
    tomorrow,
    hour: Number(get('hour')) % 24
  }
}

export default function CheckoutPage() {
  const { items: cartItems, refresh } = useCart()
  const navigate = useNavigate()

  // "Buy now" sends one product here. Without it we check out the whole cart.
  const buyNowProduct =
    (useLocation().state as CheckoutState | null)?.buyNow ?? null
  const [buyNowQty, setBuyNowQty] = useState(1)

  const items = buyNowProduct
    ? [toCartItem(buyNowProduct, buyNowQty)]
    : cartItems
  const total = items.reduce((sum, i) => sum + i.qty * i.price, 0)

  const [addresses, setAddresses] = useState<Address[]>([])
  const [loaded, setLoaded] = useState(false)
  const [addressId, setAddressId] = useState('')
  const [adding, setAdding] = useState(false)

  const [newAddress, setNewAddress] = useState({
    full_name: '',
    phone: '',
    address: ''
  })

  const [slot, setSlot] = useState<'morning' | 'evening'>('morning')
  const [day, setDay] = useState<'today' | 'tomorrow'>('tomorrow')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // Load addresses from the server and save a copy for offline use.
  // If the network fails, fall back to the saved copy.
  useEffect(() => {
    listAddresses()
      .then(async list => {
        await db.addresses.clear()
        await db.addresses.bulkPut(list)
        setAddresses(list)
        setAddressId(list[0]?.id ?? '')
        setAdding(list.length === 0)
      })
      .catch(async (e: Error) => {
        const saved = await db.addresses.toArray()
        if (saved.length > 0) {
          setAddresses(saved)
          setAddressId(saved[0].id)
        } else if (!navigator.onLine) {
          setError('Connect once to save a delivery address.')
        } else {
          setError(e.message)
        }
      })
      .finally(() => setLoaded(true))
  }, [])

  const now = indiaNow()

  const sameDayAllowed =
    slot === 'evening' && now.hour < 15

  const date =
    day === 'today' && sameDayAllowed
      ? now.today
      : now.tomorrow

  async function saveAddress(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')

    if (newAddress.full_name.trim().length < 2) {
      setError('Enter the name for delivery.')
      return
    }

    if (!/^[6-9]\d{9}$/.test(newAddress.phone.trim())) {
      setError('Enter a valid 10-digit mobile number.')
      return
    }

    if (newAddress.address.trim().length < 10) {
      setError('Enter the full address.')
      return
    }

    try {
      const saved = await addAddress({
        full_name: newAddress.full_name.trim(),
        phone: newAddress.phone.trim(),
        address: newAddress.address.trim()
      })

      await db.addresses.put(saved)
      setAddresses(list => [...list, saved])
      setAddressId(saved.id)
      setAdding(false)

      setNewAddress({
        full_name: '',
        phone: '',
        address: ''
      })
    } catch (err) {
      setError((err as Error).message)
    }
  }

  async function removeAddress(id: string) {
    setError('')

    try {
      await deleteAddress(id)
      await db.addresses.delete(id)

      const rest = addresses.filter(a => a.id !== id)

      setAddresses(rest)

      if (addressId === id) {
        setAddressId(rest[0]?.id ?? '')
      }

      if (rest.length === 0) {
        setAdding(true)
      }
    } catch (err) {
      setError((err as Error).message)
    }
  }

  async function submit() {
    if (busy) return

    setError('')

    if (!addressId) {
      setError('Choose a delivery address.')
      return
    }

    setBusy(true)

    const payload = {
      addressId,
      slot,
      date,
      notes,
      items: items.map(i => ({
        product_id: i.product_id,
        qty: i.qty
      }))
    }

    // Save the order on this device; it is sent when the network returns
    async function saveOffline() {
      await queueOrder(payload, !buyNowProduct)
      navigate('/orders', { replace: true, state: { queued: true } })
    }

    try {
      if (!navigator.onLine) {
        await saveOffline()
        return
      }

      const orderNo = await placeOrder(payload)

      // "Buy now" leaves the cart alone. A cart problem must not look like an order error.
      if (!buyNowProduct) {
        try {
          await removeFromCart(items.map(i => i.product_id))
          await refresh()
        } catch (err) {
          console.error('Could not update the cart after ordering:', err)
        }
      }

      navigate('/orders', { replace: true, state: { placed: true, orderNo } })
    } catch (err) {
      // The connection dropped while placing the order: queue it
      if (isNetworkError(err)) {
        try {
          await saveOffline()
          return
        } catch (queueErr) {
          setError((queueErr as Error).message)
        }
      } else {
        setError((err as Error).message)
      }
      setBusy(false)
    }
  }

  if (items.length === 0 && !busy) {
    return (
      <main className="mx-auto max-w-xl space-y-3 p-4">
        <h1 className="text-2xl font-bold">Checkout</h1>
        <p>Your cart is empty.</p>
        <Link to="/products" className="link">
          Browse products
        </Link>
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-xl space-y-5 p-4">
      <Link
        to={buyNowProduct ? '/products' : '/cart'}
        className="link inline-flex min-h-11 items-center"
      >
        ← {buyNowProduct ? 'Products' : 'Cart'}
      </Link>

      <h1 className="text-2xl font-bold">Checkout</h1>

      <section className="rounded-2xl border border-line bg-white p-4">
        <h2 className="font-bold">Your items</h2>

        <ul className="mt-2 space-y-1 text-sm">
          {items.map(i => (
            <li
              key={i.product_id}
              className="flex justify-between"
            >
              <span>
                {i.name} ({i.unit}) × {i.qty}
              </span>

              <span>₹{i.price * i.qty}</span>
            </li>
          ))}
        </ul>

        {buyNowProduct && (
          <div className="mt-3 flex items-center justify-between">
            <span className="text-sm">Quantity</span>
            <QuantityStepper
              value={buyNowQty}
              onChange={n => setBuyNowQty(Math.max(1, n))}
              max={Math.min(10, buyNowProduct.stock)}
            />
          </div>
        )}

        <p className="mt-2 flex justify-between font-bold">
          <span>Total</span>
          <span>₹{total}</span>
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-bold">Delivery address</h2>

        {!loaded && <p>Loading…</p>}

        {addresses.map(a => (
          <div key={a.id} className={row}>
            <label className="flex flex-1 items-start gap-3">
              <input
                type="radio"
                name="address"
                checked={addressId === a.id}
                onChange={() => setAddressId(a.id)}
                className="mt-1"
              />

              <span className="text-sm">
                <strong>{a.full_name}</strong> · {a.phone}
                <br />
                {a.address}
              </span>
            </label>

            <button
              type="button"
              onClick={() => void removeAddress(a.id)}
              className="h-11 px-2 text-sm font-semibold text-tomato-700"
            >
              Delete
            </button>
          </div>
        ))}

        {loaded && !adding && (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="link h-11"
          >
            + Add a new address
          </button>
        )}

        {adding && (
          <form
            onSubmit={saveAddress}
            className="space-y-2 rounded-2xl border border-line bg-white p-3"
          >
            <input
              aria-label="Full name"
              placeholder="Full name"
              value={newAddress.full_name}
              onChange={e =>
                setNewAddress({
                  ...newAddress,
                  full_name: e.target.value
                })
              }
              className={control}
            />

            <input
              aria-label="Phone"
              placeholder="Phone (10 digits)"
              inputMode="numeric"
              value={newAddress.phone}
              onChange={e =>
                setNewAddress({
                  ...newAddress,
                  phone: e.target.value
                })
              }
              className={control}
            />

            <textarea
              aria-label="Address"
              placeholder="House, street, area, pincode"
              value={newAddress.address}
              onChange={e =>
                setNewAddress({
                  ...newAddress,
                  address: e.target.value
                })
              }
              className="min-h-24 w-full rounded-xl border border-field bg-white p-3"
            />

            <div className="flex gap-2">
              <button type="submit" className="btn-primary">
                Save address
              </button>

              {addresses.length > 0 && (
                <button
                  type="button"
                  onClick={() => setAdding(false)}
                  className="h-12 px-3 font-semibold"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="font-bold">Delivery slot</h2>

        {(['morning', 'evening'] as const).map(s => (
          <label key={s} className={row}>
            <input
              type="radio"
              name="slot"
              checked={slot === s}
              onChange={() => setSlot(s)}
            />
            {SLOT_LABEL[s]}
          </label>
        ))}

        <h2 className="pt-2 font-bold">Delivery day</h2>

        <label className={row}>
          <input
            type="radio"
            name="day"
            checked={day === 'tomorrow' || !sameDayAllowed}
            onChange={() => setDay('tomorrow')}
          />
          Tomorrow ({now.tomorrow})
        </label>

        <label className={`${row} ${sameDayAllowed ? '' : 'opacity-50'}`}>
          <input
            type="radio"
            name="day"
            disabled={!sameDayAllowed}
            checked={day === 'today' && sameDayAllowed}
            onChange={() => setDay('today')}
          />
          Today ({now.today})
        </label>

        {!sameDayAllowed && (
          <p className="text-sm text-ink-soft">
            Same-day delivery is only for the evening slot, ordered before 3 PM.
          </p>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="font-bold">Notes (optional)</h2>

        <textarea
          aria-label="Notes"
          placeholder="Please call before delivery"
          value={notes}
          onChange={e => setNotes(e.target.value)}
          className="min-h-20 w-full rounded-xl border border-field bg-white p-3"
        />
      </section>

      <section className="space-y-2">
        <h2 className="font-bold">Payment</h2>

        <label className={row}>
          <input type="radio" name="pay" checked readOnly />
          Cash on Delivery
        </label>

        <label className={`${row} opacity-50`}>
          <input type="radio" name="pay" disabled />
          Razorpay (test mode, coming soon)
        </label>
      </section>

      {error && (
        <p role="alert" className="text-tomato-700">
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={() => void submit()}
        disabled={busy || !loaded}
        className="btn-primary"
      >
        {busy ? 'Placing order…' : `Place order · ₹${total}`}
      </button>
    </main>
  )
}