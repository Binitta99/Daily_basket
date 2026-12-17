import { Link } from 'react-router-dom'
import { useCart } from '../lib/useCart'
import { CartIcon } from './icons'

/** Cart icon with a badge showing how many different products are in the cart. */
export default function CartButton() {
  const { productCount } = useCart()
  const label = productCount === 1 ? '1 product' : `${productCount} products`

  return (
    <Link
      to="/cart"
      aria-label={`Cart, ${label}`}
      className="relative inline-flex size-11 items-center justify-center rounded-full border border-line bg-white text-ink hover:bg-leaf-50"
    >
      <CartIcon />
      {productCount > 0 && (
        <span
          aria-hidden="true"
          className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-leaf-600 px-1 text-xs font-bold text-white"
        >
          {productCount > 99 ? '99+' : productCount}
        </span>
      )}
    </Link>
  )
}
