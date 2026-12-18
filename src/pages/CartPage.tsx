import { Link, useNavigate } from 'react-router-dom'
import { useCart } from '../lib/useCart'
import { setQty, removeItem } from '../lib/cart'
import QuantityStepper from '../components/ui/QuantityStepper'
import type { CheckoutState } from '../types'

export default function CartPage() {
  const { items, total, loading, refresh } = useCart()
  const navigate = useNavigate()

  // Buy one item from the cart; the other items stay in the cart
  function buyOne(productId: string) {
    const state: CheckoutState = { cartProductIds: [productId] }
    navigate('/checkout', { state })
  }

  // Change a quantity, then reload the cart so the screen updates
  async function changeQty(productId: string, qty: number) {
    try {
      await setQty(productId, qty)
      await refresh()
    } catch (e) {
      console.error(e)
      alert('Could not update the cart. Please try again.')
    }
  }

  async function remove(productId: string) {
    try {
      await removeItem(productId)
      await refresh()
    } catch (e) {
      console.error(e)
      alert('Could not remove the item. Please try again.')
    }
  }

  if (loading) {
    return <p className="p-6">Loading…</p>
  }

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 p-8 text-center">
        <p className="text-lg font-medium">Your cart is empty</p>
        <Link to="/" className="rounded-xl bg-green-600 px-5 py-3 text-white">
          Start shopping
        </Link>
      </div>
    )
  }

  return (
    <div className="pb-28">
      <h1 className="p-4 text-xl font-semibold">Cart</h1>
      <ul className="divide-y">
        {items.map((i) => (
          <li key={i.product_id} className="flex items-center gap-3 p-4">
            <img
              src={i.image_url ?? '/placeholder.png'}
              alt=""
              className="h-16 w-16 rounded-lg object-cover"
            />
            <div className="flex-1">
              <p className="font-medium">{i.name}</p>
              <p className="text-sm text-gray-500">{i.unit} · ₹{i.price}</p>
              <button
                type="button"
                className="mt-2 h-9 rounded-lg bg-yolk-400 px-3 text-sm font-bold text-ink hover:brightness-95"
                onClick={() => buyOne(i.product_id)}
              >
                Buy now
              </button>
            </div>
            <QuantityStepper value={i.qty} onChange={(n) => changeQty(i.product_id, n)} />
            <button
              type="button"
              aria-label={`Remove ${i.name}`}
              className="h-11 w-11"
              onClick={() => remove(i.product_id)}
            >
              ✕
            </button>
          </li>
        ))}
      </ul>
      <div className="fixed inset-x-0 bottom-0 border-t bg-white p-4">
        <div className="mb-2 flex justify-between font-semibold">
          <span>Total</span>
          <span>₹{total.toFixed(2)}</span>
        </div>
        <Link
          to="/checkout"
          className="block rounded-xl bg-green-600 py-3 text-center font-medium text-white"
        >
          Proceed to checkout
        </Link>
      </div>
    </div>
  )
}