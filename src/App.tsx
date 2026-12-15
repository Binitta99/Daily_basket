import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './auth/AuthProvider'
import { GuestOnly, RequireAuth } from './auth/guards'
import { SetupNotice } from './components/SetupNotice'
import { isSupabaseConfigured } from './lib/supabase'
import HomePage from './pages/HomePage'
import LoginPage from './pages/LoginPage'
import SignupPage from './pages/SignupPage'
import CartPage from './pages/CartPage'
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
    <Route index element={<HomePage />} />
    <Route path="/cart" element={<CartPage />} />
  </Route>

  <Route path="*" element={<Navigate to="/" replace />} />
</Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
