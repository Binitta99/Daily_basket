import { useNavigate } from 'react-router-dom'
import { addToCart } from '../lib/cart'
import { useCart } from '../lib/useCart'
import type { Product } from '../types'

export default function AddToCartButton({ product }: { product: Product }) {
  const navigate = useNavigate()
  const { refresh } = useCart()

  if (product.stock <= 0) {
    return <span className="text-sm text-gray-500">Out of stock</span>
  }

  async function handleClick() {
    try {
      await addToCart(product) // save to the database
      await refresh()          // update the badge and cart page
      navigate('/cart')
    } catch (e) {
      console.error(e)
      alert('Could not add to cart. Please try again.')
    }
  }

  return (
    <button
      type="button"
      className="h-11 w-full rounded-xl bg-green-600 px-4 text-sm font-medium text-white"
      onClick={handleClick}
    >
      Add to cart
    </button>
  )
}