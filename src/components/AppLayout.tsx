import { Link, Outlet } from 'react-router-dom'
import CartButton from './CartButton'

export default function AppLayout() {
  return (
    <>
      <header className="sticky top-0 z-10 flex items-center justify-between bg-white/90 px-4 py-3 backdrop-blur">
        <Link to="/" className="font-bold text-leaf-700">Daily Basket</Link>
        <div className="flex items-center gap-4">
          <Link to="/orders" className="link inline-flex h-11 items-center">Orders</Link>
          <CartButton />
        </div>
      </header>
      <Outlet />
    </>
  )
}
