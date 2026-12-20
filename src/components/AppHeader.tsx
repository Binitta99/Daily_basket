import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Logo } from './Logo'
import ProfileMenu from './ProfileMenu'

interface AppHeaderProps {
  /** Page links shown next to the icons, for example Orders. */
  nav?: ReactNode
  /** Extra buttons shown before the profile icon, for example the cart. */
  actions?: ReactNode
  /** Extra content inside the profile card, for example the admin alert switches. */
  profileExtra?: ReactNode
}

/**
 * The one header used on every page after login.
 * Logo on the left, profile icon on the top right.
 */
export default function AppHeader({ nav, actions, profileExtra }: AppHeaderProps) {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-2">
        <Link to="/">
          <Logo />
        </Link>

        <div className="flex items-center gap-2 sm:gap-3">
          {nav}
          {actions}
          <ProfileMenu>{profileExtra}</ProfileMenu>
        </div>
      </div>
    </header>
  )
}
