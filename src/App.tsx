
import {
  BrowserRouter,
  Navigate,
  Outlet,
  Route,
  Routes
} from 'react-router-dom'

import { AuthProvider } from './auth/AuthProvider'
import {
  GuestOnly,
  RequireAuth
} from './auth/guards'
import { useAuth } from './auth/useAuth'

import AdminLayout from './components/AdminLayout'
import AppLayout from './components/AppLayout'
import { SetupNotice } from './components/SetupNotice'

import { CartProvider } from './lib/CartProvider'
import { isSupabaseConfigured } from './lib/supabase'

import AdminDashboardPage from './pages/AdminDashboardPage'
import AdminRefundsPage from './pages/AdminRefundsPage'
import AdminProductsPage from './pages/AdminProductsPage'
import AdminOrdersPage from './pages/AdminOrdersPage'
import CartPage from './pages/CartPage'
import CheckoutPage from './pages/CheckoutPage'
import HomePage from './pages/HomePage'
import LoginPage from './pages/LoginPage'
import OrdersPage from './pages/OrdersPage'
import ProductsPage from './pages/ProductsPage'
import SignupPage from './pages/SignupPage'

function StartPage() {
  const { isAdmin, profileLoading } = useAuth()

  if (profileLoading) {
    return <p className="p-6">Loading...</p>
  }

  return isAdmin
    ? <Navigate to="/admin" replace />
    : <HomePage />
}

function CartLayout() {
  const { user } = useAuth()
  // key = user id: if another account takes over (login in another tab) the whole
  // customer area remounts, so no cart/orders from the previous user stay on screen
  return (
    <CartProvider key={user?.id ?? 'none'}>
      <Outlet />
    </CartProvider>
  )
}

export default function App() {
  if (!isSupabaseConfigured) {
    return <SetupNotice />
  }

  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* Login and signup */}
          <Route element={<GuestOnly />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />
          </Route>

          {/* Customer pages */}
          <Route element={<RequireAuth />}>
            <Route element={<CartLayout />}>
              <Route element={<AppLayout />}>
                <Route index element={<StartPage />} />
                <Route path="/products" element={<ProductsPage />} />
                <Route path="/cart" element={<CartPage />} />
                <Route path="/checkout" element={<CheckoutPage />} />
                <Route path="/orders" element={<OrdersPage />} />
              </Route>
            </Route>
          </Route>

          {/* Admin pages */}
          <Route element={<RequireAuth role="admin" />}>
            <Route element={<AdminLayout />}>
              <Route path="/admin" element={<AdminDashboardPage />} />
              <Route path="/admin/products" element={<AdminProductsPage />} />
              <Route path="/admin/orders" element={<AdminOrdersPage />} />
              <Route path="/admin/refunds" element={<AdminRefundsPage />} />
            </Route>
          </Route>

          {/* Unknown routes */}
          <Route
            path="*"
            element={<Navigate to="/" replace />}
          />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
