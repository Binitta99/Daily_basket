import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useAuth } from '../auth/useAuth'
import { cn } from '../lib/cn'
import { LogOutIcon, UserIcon } from './icons'

const ROLE_LABEL = { admin: 'Admin', customer: 'Customer' } as const

const ROLE_STYLE = {
  admin: 'bg-yolk-400 text-ink',
  customer: 'bg-leaf-100 text-leaf-700',
} as const

/**
 * Profile icon for the top right of the header.
 * Clicking it opens a small card with the user's name, email and role, plus Log out.
 */
export default function ProfileMenu({ children }: { children?: ReactNode }) {
  const { user, profile, profileLoading, displayName, signOut } = useAuth()
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)

  // While the card is open: close it on an outside click or when Escape is pressed.
  useEffect(() => {
    if (!open) return

    function handlePointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false)
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      setOpen(false)
      buttonRef.current?.focus()
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  const role = profile?.role ?? 'customer'

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-label="Profile"
        aria-expanded={open}
        aria-controls="profile-card"
        onClick={() => setOpen((isOpen) => !isOpen)}
        className={cn(
          'inline-flex size-11 items-center justify-center rounded-full border border-line text-ink hover:bg-leaf-50',
          open ? 'bg-leaf-100' : 'bg-white',
        )}
      >
        <UserIcon />
      </button>

      {open && (
        <div
          id="profile-card"
          aria-label="Profile details"
          className="absolute right-0 top-full mt-2 max-h-[calc(100svh-5rem)] w-80 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-2xl border border-line bg-white p-4 shadow-lg"
        >
          <p className="break-words font-bold text-ink">{displayName}</p>
          <p className="break-all text-sm text-ink-soft">{user?.email}</p>

          <p className="mt-3 flex items-center gap-2 text-sm text-ink-soft">
            Role
            <span
              className={cn(
                'rounded-full px-2.5 py-0.5 text-xs font-bold',
                profileLoading ? 'bg-line text-ink-soft' : ROLE_STYLE[role],
              )}
            >
              {profileLoading ? 'Loading…' : ROLE_LABEL[role]}
            </span>
          </p>

          {children && (
            <>
              <hr className="my-3 border-line" />
              {children}
            </>
          )}

          <hr className="my-3 border-line" />

          <button
            type="button"
            onClick={() => void signOut()}
            className="flex h-11 w-full items-center gap-2 rounded-xl px-2 font-semibold text-tomato-700 hover:bg-leaf-50"
          >
            <LogOutIcon />
            Log out
          </button>
        </div>
      )}
    </div>
  )
}
