import { useNavigate } from 'react-router-dom'
import type { CheckoutState, Product } from '../types'

/** Buys just this one product: opens checkout with only this product, the cart is not used. */
export default function BuyNowButton({ product }: { product: Product }) {
  const navigate = useNavigate()

  function handleClick() {
    const state: CheckoutState = { buyNow: product }
    navigate('/checkout', { state })
  }

  return (
    <button
      type="button"
      className="h-11 w-full rounded-xl bg-yolk-400 px-4 text-sm font-bold text-ink hover:brightness-95"
      onClick={handleClick}
    >
      Buy now
    </button>
  )
}
