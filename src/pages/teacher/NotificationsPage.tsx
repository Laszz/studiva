import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Spinner } from '../../components/ui/Spinner'

type Notification = {
  id: string
  type: string
  title: string
  message: string
  read_at: string | null
  created_at: string
}

const PAGE_SIZE = 10

const typeLabel: Record<string, string> = {
  course_submitted: 'Pengajuan',
  course_review: 'Review',
  course_inactive: 'Kursus',
}

function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

export default function NotificationsPage() {
  const { profile } = useAuth()

  const [items, setItems] = useState<Notification[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!profile) return
    let active = true

    const load = async () => {
      const { data, error: loadError } = await supabase
        .from('notifications')
        .select('id, type, title, message, read_at, created_at')
        .eq('user_id', profile.id)
        .order('created_at', { ascending: false })
        .range(0, PAGE_SIZE - 1)

      if (!active) return
      if (loadError) {
        setError('Notifikasi gagal dimuat. Coba lagi.')
        setLoading(false)
        return
      }
      setItems((data ?? []) as Notification[])
      setHasMore((data ?? []).length === PAGE_SIZE)
      setLoading(false)
    }

    void load()
    return () => {
      active = false
    }
  }, [profile])

  const loadMore = async () => {
    if (!profile || loadingMore) return
    setLoadingMore(true)
    setError('')
    const { data, error: loadError } = await supabase
      .from('notifications')
      .select('id, type, title, message, read_at, created_at')
      .eq('user_id', profile.id)
      .order('created_at', { ascending: false })
      .range(items.length, items.length + PAGE_SIZE - 1)
    setLoadingMore(false)
    if (loadError) {
      setError('Notifikasi gagal dimuat. Coba lagi.')
      return
    }
    const next = (data ?? []) as Notification[]
    setItems((prev) => [...prev, ...next])
    setHasMore(next.length === PAGE_SIZE)
  }

  const markRead = async (id: string) => {
    if (!profile) return
    setError('')
    const { error: updateError } = await supabase
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('id', id)
      .eq('user_id', profile.id)
      .is('read_at', null)
    if (updateError) {
      setError('Gagal menandai notifikasi. Coba lagi.')
      return
    }
    setItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, read_at: new Date().toISOString() } : item,
      ),
    )
  }

  const markAllRead = async () => {
    if (!profile) return
    setError('')
    const { error: updateError } = await supabase
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('user_id', profile.id)
      .is('read_at', null)
    if (updateError) {
      setError('Gagal menandai notifikasi. Coba lagi.')
      return
    }
    const now = new Date().toISOString()
    setItems((prev) =>
      prev.map((item) => (item.read_at ? item : { ...item, read_at: now })),
    )
  }

  const unreadCount = items.filter((item) => !item.read_at).length

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-text">Notifikasi</h1>
          <p className="mt-1 text-sm text-text-muted">
            {unreadCount > 0
              ? `${unreadCount} notifikasi belum dibaca.`
              : 'Semua notifikasi sudah dibaca.'}
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => void markAllRead()}
          disabled={unreadCount === 0 || loading}
        >
          Tandai semua dibaca
        </Button>
      </div>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      {loading ? (
        <Spinner label="Memuat notifikasi…" />
      ) : items.length === 0 ? (
        <EmptyState
          title="Belum ada notifikasi"
          description="Kabar tentang pengajuan dan review kursusmu akan muncul di sini."
        />
      ) : (
        <>
          <ul className="space-y-2">
            {items.map((item) => (
              <li
                key={item.id}
                className={`rounded-lg border p-4 ${
                  item.read_at
                    ? 'border-border bg-surface'
                    : 'border-primary-strong/30 bg-primary-strong/5'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={item.read_at ? 'neutral' : 'info'}>
                        {item.read_at ? 'Dibaca' : 'Belum dibaca'}
                      </Badge>
                      <span className="text-xs font-medium text-text-muted">
                        {typeLabel[item.type] ?? 'Info'}
                      </span>
                      <span className="text-xs text-text-muted">
                        {formatDateTime(item.created_at)}
                      </span>
                    </div>
                    <p className="mt-2 font-medium text-text">{item.title}</p>
                    <p className="mt-1 text-sm text-text-muted">{item.message}</p>
                  </div>
                  {!item.read_at && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => void markRead(item.id)}
                    >
                      Tandai dibaca
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {hasMore && (
            <Button
              variant="secondary"
              onClick={() => void loadMore()}
              loading={loadingMore}
            >
              Muat lebih banyak
            </Button>
          )}
        </>
      )}
    </div>
  )
}
