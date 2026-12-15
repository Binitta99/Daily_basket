import type { Product } from '../types'
import AddToCartButton from './AddToCartButton'

export function ProductCard({ product }: { product: Product }) {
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
      <p className={product.stock > 0 ? 'text-sm text-leaf-700' : 'text-sm text-tomato-700'}>
        {product.stock > 0 ? 'In stock' : 'Out of stock'}
        <div className="mt-2 flex items-center justify-between gap-2">
  <p className={product.stock > 0 ? 'text-sm text-leaf-700' : 'text-sm text-tomato-700'}>
    {product.stock > 0 ? 'In stock' : 'Out of stock'}
  </p>
  <AddToCartButton product={product} />
</div>

      </p>
    </li>
  )
}