
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Logo } from './Logo'
import ProfileMenu from './ProfileMenu'
import NotificationBell from './NotificationBell'

interface AppHeaderProps {
  nav?: ReactNode
  actions?: ReactNode
  profileExtra?: ReactNode
  showNotifications?: boolean
}

export default function AppHeader({
  nav,
  actions,
  profileExtra,
  showNotifications = true
}: AppHeaderProps) {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-2">
        <Link to="/">
          <Logo />
        </Link>

        <div className="flex items-center gap-2 sm:gap-3">
          {nav}
          {actions}

          {showNotifications && <NotificationBell />}

          <ProfileMenu>{profileExtra}</ProfileMenu>
        </div>
      </div>
    </header>
  )
}
