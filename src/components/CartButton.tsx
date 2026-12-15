import { Link } from 'react-router-dom';
import { useCart } from '../lib/useCart';

export default function CartButton() {
  const { count } = useCart();

  return (
    <Link
      to="/cart"
      aria-label={`Cart, ${count} items`}
      className="relative inline-flex h-11 min-w-11 items-center justify-center rounded-xl border px-3"
    >
      <span aria-hidden="true">🛒</span>
      {count > 0 && (
        <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-green-600 px-1 text-xs font-medium text-white">
          {count}
        </span>
      )}
    </Link>
  );
}