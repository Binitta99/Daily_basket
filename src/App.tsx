import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './auth/AuthProvider'
import { GuestOnly, RequireAuth } from './auth/guards'
import { useAuth } from './auth/useAuth'
import { SetupNotice } from './components/SetupNotice'
import { isSupabaseConfigured } from './lib/supabase'
import AdminProductsPage from './pages/AdminProductsPage'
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
          {/* Only for signed-out visitors */}
          <Route element={<GuestOnly />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />
          </Route>

          {/* Needs a signed-in user. Add shop pages here. For admin-only pages use <RequireAuth role="admin" /> */}
          <Route element={<RequireAuth />}>
            <Route index element={<StartPage />} />
            <Route path="/products" element={<ProductsPage />} />
          </Route>

          <Route element={<RequireAuth role="admin" />}>
            <Route path="/admin/products" element={<AdminProductsPage />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
