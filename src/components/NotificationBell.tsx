import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Bell } from '@phosphor-icons/react'
import { supabase } from '../lib/supabase'

type BellNotification = {
  id: string
  course_id: string | null
  type: string
  title: string
  message: string
  read_at: string | null
}

export function NotificationBell({
  userId,
  linkFor,
  allHref,
  allLabel = 'Lihat semua',
}: {
  userId: string
  linkFor: (item: BellNotification) => string
  allHref?: string
  allLabel?: string
}) {
  const [notifications, setNotifications] = useState<BellNotification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    let active = true

    const load = async () => {
      const [listResult, unreadResult] = await Promise.all([
        supabase
          .from('notifications')
          .select('id, course_id, type, title, message, read_at')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(5),
        supabase
          .from('notifications')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', userId)
          .is('read_at', null),
      ])
      if (!active) return
      if (!listResult.error) {
        setNotifications((listResult.data ?? []) as BellNotification[])
      }
      if (!unreadResult.error) setUnreadCount(unreadResult.count ?? 0)
    }

    void load()
    return () => {
      active = false
    }
  }, [userId])

  useEffect(() => {
    if (!open) return
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [open])

  return (
    <div className="relative">
      <button
        type="button"
        aria-label={
          unreadCount > 0
            ? `Notifikasi, ${unreadCount} belum dibaca`
            : 'Notifikasi'
        }
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="relative inline-flex h-11 w-11 items-center justify-center text-text hover:text-primary-strong"
      >
        <Bell size={24} aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 inline-flex min-w-5 items-center justify-center rounded-full bg-danger px-1.5 text-xs font-semibold text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-10"
            aria-hidden="true"
            onClick={() => setOpen(false)}
          />
          <div
            role="dialog"
            aria-label="Notifikasi terbaru"
            className="absolute right-0 z-20 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-lg border border-border bg-surface shadow-lg"
          >
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <p className="text-sm font-medium text-text">Notifikasi</p>
              {allHref && (
                <Link
                  to={allHref}
                  onClick={() => setOpen(false)}
                  className="text-xs font-medium text-primary-strong hover:underline"
                >
                  {allLabel}
                </Link>
              )}
            </div>
            {notifications.length === 0 ? (
              <p className="px-4 py-6 text-sm text-text-muted">
                Belum ada notifikasi.
              </p>
            ) : (
              <ul className="max-h-80 divide-y divide-border overflow-y-auto">
                {notifications.map((item) => (
                  <li key={item.id}>
                    <Link
                      to={linkFor(item)}
                      onClick={() => {
                        setOpen(false)
                        if (!item.read_at) {
                          void supabase
                            .from('notifications')
                            .update({ read_at: new Date().toISOString() })
                            .eq('id', item.id)
                            .eq('user_id', userId)
                            .then(() => {})
                        }
                      }}
                      className="flex items-start gap-2 px-4 py-3 hover:bg-surface-muted/20"
                    >
                      {!item.read_at && (
                        <span
                          className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-danger"
                          aria-label="Belum dibaca"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-text">
                          {item.title}
                        </p>
                        <p className="mt-0.5 line-clamp-2 text-xs text-text-muted">
                          {item.message}
                        </p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  )
}
