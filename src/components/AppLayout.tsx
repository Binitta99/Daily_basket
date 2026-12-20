
import { Link, Outlet } from 'react-router-dom'
import AppHeader from './AppHeader'
import CartButton from './CartButton'
import OfflineBanner from './OfflineBanner'
import CustomerOrderAlerts from './CustomerOrderAlerts'

/** Layout for customer pages: header with Orders, cart and profile icon. */
export default function AppLayout() {
  return (
    <>
      <AppHeader
        nav={
          <Link to="/orders" className="link inline-flex h-11 items-center">
            Orders
          </Link>
        }
        actions={<CartButton />}
        profileExtra={<CustomerOrderAlerts />}
      />

      <OfflineBanner />
      <Outlet />
    </>
  )
}
