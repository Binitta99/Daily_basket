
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

/** Get date and hour using India time */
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

  // Buy Now or normal cart checkout
  const buyNowProduct =
    (useLocation().state as CheckoutState | null)?.buyNow ?? null

  const [buyNowQty, setBuyNowQty] = useState(1)

  const items = buyNowProduct
    ? [toCartItem(buyNowProduct, buyNowQty)]
    : cartItems

  const total = items.reduce(
    (sum, i) => sum + i.qty * i.price,
    0
  )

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

  // Tomorrow is selected by default
  const [deliveryDate, setDeliveryDate] = useState(
    () => indiaNow().tomorrow
  )

  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // Load delivery addresses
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

  // Same-day delivery only for evening before 3 PM
  const sameDayAllowed =
    slot === 'evening' && now.hour < 15

  // Selected delivery date
  const date = deliveryDate

  // Change delivery slot
  function changeSlot(nextSlot: 'morning' | 'evening') {
    setSlot(nextSlot)

    // Morning delivery cannot be scheduled for today
    if (nextSlot === 'morning' && deliveryDate === now.today) {
      setDeliveryDate(now.tomorrow)
    }
  }

  // Change calendar date
  function changeDeliveryDate(selectedDate: string) {
    setError('')

    if (!selectedDate) return

    if (selectedDate < now.today) {
      setError('Please select a valid delivery date.')
      return
    }

    if (selectedDate === now.today && !sameDayAllowed) {
      setError(
        'Today is available only for evening delivery before 3 PM.'
      )
      setDeliveryDate(now.tomorrow)
      return
    }

    setDeliveryDate(selectedDate)
  }

  // Save delivery address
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

  // Delete address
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

  // Place order
  async function submit() {
    if (busy) return

    setError('')

    if (!addressId) {
      setError('Choose a delivery address.')
      return
    }

    // Validate delivery date
    const current = indiaNow()

    if (!deliveryDate || deliveryDate < current.today) {
      setError('Please select a valid delivery date.')
      return
    }

    const currentSameDayAllowed =
      slot === 'evening' && current.hour < 15

    if (
      deliveryDate === current.today &&
      !currentSameDayAllowed
    ) {
      setError(
        'Same-day delivery is available only for evening orders before 3 PM.'
      )
      setDeliveryDate(current.tomorrow)
      return
    }

    setBusy(true)

    const payload = {
      addressId,
      slot,
      date: deliveryDate,
      notes,
      items: items.map(i => ({
        product_id: i.product_id,
        qty: i.qty
      }))
    }

    // Save order offline
    async function saveOffline() {
      await queueOrder(payload, !buyNowProduct)

      navigate('/orders', {
        replace: true,
        state: { queued: true }
      })
    }

    try {
      if (!navigator.onLine) {
        await saveOffline()
        return
      }

      const orderNo = await placeOrder(payload)

      // Clear cart after successful order
      if (!buyNowProduct) {
        try {
          await removeFromCart(items.map(i => i.product_id))
          await refresh()
        } catch (err) {
          console.error(
            'Could not update the cart after ordering:',
            err
          )
        }
      }

      navigate('/orders', {
        replace: true,
        state: { placed: true, orderNo }
      })
    } catch (err) {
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

  // Empty cart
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

      {/* Your items */}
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

      {/* Delivery address */}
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

      {/* Delivery slot */}
      <section className="space-y-2">
        <h2 className="font-bold">Delivery slot</h2>

        {(['morning', 'evening'] as const).map(s => (
          <label key={s} className={row}>
            <input
              type="radio"
              name="slot"
              checked={slot === s}
              onChange={() => changeSlot(s)}
            />

            {SLOT_LABEL[s]}
          </label>
        ))}

        {/* Calendar delivery date */}
        <h2 className="pt-2 font-bold">Choose delivery date</h2>

        <input
          type="date"
          aria-label="Choose delivery date"
          value={deliveryDate}
          min={sameDayAllowed ? now.today : now.tomorrow}
          onChange={e => changeDeliveryDate(e.target.value)}
          className={control}
          required
        />

        <p className="text-sm text-ink-soft">
          Select your preferred delivery date from the calendar.
        </p>

        <div className="rounded-xl bg-leaf-100 p-3">
          <p className="text-sm font-semibold">
            Selected delivery
          </p>

          <p className="text-sm">
            {new Date(
              `${deliveryDate}T12:00:00`
            ).toLocaleDateString('en-IN', {
              day: 'numeric',
              month: 'long',
              year: 'numeric'
            })}
            {' · '}
            {SLOT_LABEL[slot]}
          </p>
        </div>

        {!sameDayAllowed && (
          <p className="text-sm text-ink-soft">
            Same-day delivery is only for the evening slot, ordered before 3 PM.
          </p>
        )}
      </section>

      {/* Delivery notes */}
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

      {/* Payment */}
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

      {/* Error message */}
      {error && (
        <p role="alert" className="text-tomato-700">
          {error}
        </p>
      )}

      {/* Place order */}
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
