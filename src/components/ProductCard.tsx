import type { Product } from '../types'
import AddToCartButton from './AddToCartButton'
import BuyNowButton from './BuyNowButton'

export function ProductCard({ product }: { product: Product }) {
  const inStock = product.stock > 0

  return (
    <li className="rounded-2xl border border-line bg-white p-3">
      {product.image_url ? (
        <img src={product.image_url} alt="" loading="lazy" className="aspect-square w-full rounded-xl object-cover" />
      ) : (
        <div aria-hidden="true" className="grid aspect-square w-full place-items-center rounded-xl bg-leaf-100 text-3xl font-bold text-leaf-700">
          {product.name[0]}
        </div>
      )}
      <h3 className="mt-2 font-semibold text-ink">{product.name}</h3>
      <p className="text-sm text-ink-soft">{product.unit}</p>
      <p className="mt-1 text-lg font-bold">₹{product.price}</p>
      <p className={inStock ? 'mt-2 text-sm text-leaf-700' : 'mt-2 text-sm text-tomato-700'}>
        {inStock ? 'In stock' : 'Out of stock'}
      </p>

      {inStock && (
        <div className="mt-2 grid gap-2">
          <AddToCartButton product={product} />
          <BuyNowButton product={product} />
        </div>
      )}
    </li>
  )
}
