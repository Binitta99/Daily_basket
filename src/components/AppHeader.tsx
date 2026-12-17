import { Link } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { Logo } from './Logo'

export default function AppHeader({
  widthClass = 'max-w-5xl'
}: {
  widthClass?: string
}) {
  const { signOut } = useAuth()

  return (
    <div className={`mx-auto ${widthClass} px-4 pt-4`}>
      <header className="flex items-center justify-between rounded-xl bg-white p-4">
        <Logo />

        <div className="flex flex-wrap items-center gap-3">
          <Link to="/products" className="link">
            Products
          </Link>

          <Link
            to="/profile"
            aria-label="Profile"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-line"
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="8" r="4" />
              <path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" />
            </svg>
          </Link>

          <button
            type="button"
            onClick={signOut}
            className="font-semibold"
          >
            Log out
          </button>
        </div>
      </header>
    </div>
  )
}