import { useNavigate } from 'react-router-dom'
import { addToCart } from '../lib/cart'
import type { Product } from '../types'

export default function AddToCartButton({ product }: { product: Product }) {
  const navigate = useNavigate()

  if (product.stock <= 0) {
    return <span className="text-sm text-gray-500">Out of stock</span>
  }

  async function handleClick() {
    await addToCart(product)
    navigate('/cart')
  }

  return (
    <button
      type="button"
      className="h-11 rounded-xl bg-green-600 px-4 text-sm font-medium text-white"
      onClick={handleClick}
    >
      Add to cart
    </button>
  )
}
// import { useLiveQuery } from 'dexie-react-hooks';
// import { db } from '../lib/db';
// import { addToCart, setQty } from '../lib/cart';
// import QuantityStepper from './ui/QuantityStepper';
// import type { Product } from '../types';

// export default function AddToCartButton({ product }: { product: Product }) {
//   const line = useLiveQuery(() => db.cart.get(product.id), [product.id]);

//   if (product.stock <= 0) {
//     return <span className="text-sm text-gray-500">Out of stock</span>;
//   }
//   if (!line) {
//     return (
//       <button
//         type="button"
//         className="h-11 rounded-xl bg-green-600 px-5 font-medium text-white"
//         onClick={() => addToCart(product)}
//       >
//         Add
//       </button>
//     );
//   }
//   return <QuantityStepper value={line.qty} onChange={(n) => setQty(product.id, n)} />;
// }