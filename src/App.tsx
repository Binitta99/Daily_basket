import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './auth/AuthProvider'
import { GuestOnly, RequireAuth } from './auth/guards'
import { useAuth } from './auth/useAuth'
import { SetupNotice } from './components/SetupNotice'
import { isSupabaseConfigured } from './lib/supabase'
import AdminProductsPage from './pages/AdminProductsPage'
import AppLayout from './components/AppLayout'
import CartPage from './pages/CartPage'
import HomePage from './pages/HomePage'
import LoginPage from './pages/LoginPage'
import SignupPage from './pages/SignupPage'
import ProductsPage from './pages/ProductsPage'

/** Sends admins to their page and shows customers the shop. */
function StartPage() {
  const { isAdmin, profileLoading } = useAuth()
  if (profileLoading) return <p className="p-6">Loading…</p>
  return isAdmin ? <Navigate to="/admin/products" replace /> : <HomePage />
}

export default function App() {
  if (!isSupabaseConfigured) return <SetupNotice />

  return (
    <BrowserRouter>
      <AuthProvider>
       <Routes>
  <Route element={<GuestOnly />}>
    <Route path="/login" element={<LoginPage />} />
    <Route path="/signup" element={<SignupPage />} />
  </Route>

  <Route element={<RequireAuth />}>
    <Route index element={<HomePage />} />
    <Route path="/products" element={<ProductsPage />} />
    <Route path="/cart" element={<CartPage />} />
  </Route>

 
  <Route element={<RequireAuth />}>
  <Route element={<AppLayout />}>
    <Route index element={<StartPage />} />
    <Route path="/products" element={<ProductsPage />} />
    <Route path="/cart" element={<CartPage />} />
  </Route>
    <Route element={<RequireAuth role="admin" />}>
            <Route path="/admin/products" element={<AdminProductsPage />} />
          </Route>
</Route>
 {/* her admin route, keep whatever guard she used, e.g. role="admin" */}

  <Route path="*" element={<Navigate to="/" replace />} />
</Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
