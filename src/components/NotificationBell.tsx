
import { useEffect, useState } from 'react'
import { Bell, CheckCheck, X } from 'lucide-react'
import { supabase } from '../lib/supabase'

interface Notification {
  id: string
  user_id: string
  order_id: string | null
  order_no: number | null
  title: string
  message: string
  type: string
  is_read: boolean
  created_at: string
}

export default function NotificationBell() {
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [userId, setUserId] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const unreadCount = notifications.filter(
    notification => !notification.is_read
  ).length

  useEffect(() => {
    let channel: ReturnType<typeof supabase.channel> | undefined
    let active = true

    async function setupNotifications() {
      setLoading(true)
      setError('')

      const { data, error: authError } = await supabase.auth.getUser()

      if (!active) return

      if (authError || !data.user) {
        setError('Please log in to view notifications.')
        setLoading(false)
        return
      }

      const currentUserId = data.user.id
      setUserId(currentUserId)

      async function loadNotifications() {
        const { data: rows, error: queryError } = await supabase
          .from('notifications')
          .select('*')
          .eq('user_id', currentUserId)
          .order('created_at', { ascending: false })
          .limit(20)

        if (!active) return

        if (queryError) {
          setError(queryError.message)
          return
        }

        setNotifications((rows ?? []) as Notification[])
        setError('')
      }

      await loadNotifications()

      if (!active) return

      channel = supabase
        .channel(`customer-notifications-${currentUserId}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'notifications',
            filter: `user_id=eq.${currentUserId}`
          },
          () => {
            void loadNotifications()
          }
        )
        .subscribe()

      setLoading(false)
    }

    void setupNotifications()

    return () => {
      active = false
      if (channel) {
        void supabase.removeChannel(channel)
      }
    }
  }, [])

  async function markAsRead(id: string) {
    if (!userId) return

    const { error: updateError } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('id', id)
      .eq('user_id', userId)

    if (updateError) {
      setError(updateError.message)
      return
    }

    setNotifications(previous =>
      previous.map(notification =>
        notification.id === id
          ? { ...notification, is_read: true }
          : notification
      )
    )
  }

  async function markAllAsRead() {
    if (!userId || unreadCount === 0) return

    const { error: updateError } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('user_id', userId)
      .eq('is_read', false)

    if (updateError) {
      setError(updateError.message)
      return
    }

    setNotifications(previous =>
      previous.map(notification => ({
        ...notification,
        is_read: true
      }))
    )
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen(previous => !previous)}
        className="relative flex h-10 w-10 items-center justify-center rounded-full text-gray-700 hover:bg-gray-100"
        aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
        aria-expanded={open}
      >
        <Bell size={21} />

        {unreadCount > 0 && (
          <span className="absolute right-0 top-0 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-xs font-semibold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-12 z-50 w-[min(340px,calc(100vw-24px))] overflow-hidden rounded-xl border border-gray-200 bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
            <div>
              <h3 className="font-semibold text-gray-900">
                Notifications
              </h3>
              <p className="text-xs text-gray-500">
                {unreadCount} unread
              </p>
            </div>

            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => void markAllAsRead()}
                  className="flex items-center gap-1 text-xs font-medium text-green-700 hover:underline"
                >
                  <CheckCheck size={15} />
                  Mark all read
                </button>
              )}

              <button
                type="button"
                onClick={() => setOpen(false)}
                className="-mr-2 flex h-10 w-10 items-center justify-center rounded-full text-gray-500 hover:bg-gray-100 hover:text-gray-900"
                aria-label="Close notifications"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          <div className="max-h-96 overflow-y-auto">
            {loading ? (
              <p className="p-5 text-center text-sm text-gray-500">
                Loading notifications...
              </p>
            ) : error ? (
              <p className="p-5 text-sm text-red-600">{error}</p>
            ) : notifications.length === 0 ? (
              <p className="p-5 text-center text-sm text-gray-500">
                No notifications yet.
              </p>
            ) : (
              notifications.map(notification => (
                <div
                  key={notification.id}
                  className={`border-b border-gray-100 px-4 py-3 ${
                    notification.is_read ? 'bg-white' : 'bg-green-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-gray-900">
                        {notification.title}
                      </p>

                     <p className="mt-1 text-sm text-gray-600">
  {notification.message.replace(/\s#\d+/g, '')}
</p>

                      <p className="mt-2 text-xs text-gray-400">
                        {new Date(notification.created_at).toLocaleString()}
                      </p>
                    </div>

                    {!notification.is_read && (
                      <button
                        type="button"
                        onClick={() => void markAsRead(notification.id)}
                        className="shrink-0 text-xs font-medium text-green-700 hover:underline"
                      >
                        Mark read
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}
