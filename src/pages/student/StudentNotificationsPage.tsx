import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Spinner } from '../../components/ui/Spinner'

type Notification = {
  id: string
  course_id: string | null
  type: string
  title: string
  message: string
  read_at: string | null
  created_at: string
}

const PAGE_SIZE = 10

const typeLabels: Record<string, string> = {
  payment_paid: 'Pembelian',
  payment_failed: 'Pembelian',
  payment_expired: 'Pembelian',
  subscription_active: 'Langganan',
  subscription_renewed: 'Langganan',
  subscription_expired: 'Langganan',
}

function typeLabel(type: string): string {
  if (type.startsWith('subscription_reminder_7d')) return 'Pengingat H-7'
  if (type.startsWith('subscription_reminder_1d')) return 'Pengingat H-1'
  return typeLabels[type] ?? 'Info'
}

function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

function actionErrorMessage(error: unknown, fallback: string): string {
  const message = (error as { message?: unknown } | null)?.message
  if (typeof message === 'string' && /failed to fetch|networkerror|network error|network request failed|load failed/i.test(message)) {
    return 'Tidak dapat terhubung ke server. Coba lagi.'
  }
  return fallback
}

export default function StudentNotificationsPage() {
  const { profile, loading: authLoading } = useAuth()
  const userId = profile?.id

  const [items, setItems] = useState<Notification[]>([])
  const [total, setTotal] = useState(0)
  const [unreadTotal, setUnreadTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [markingAll, setMarkingAll] = useState(false)

  useEffect(() => {
    if (!userId) return
    let active = true

    const load = async () => {
      setLoading(true)
      setLoadError('')
      const from = (page - 1) * PAGE_SIZE
      const [listResult, unreadResult] = await Promise.all([
        supabase
          .from('notifications')
          .select(
            'id, course_id, type, title, message, read_at, created_at',
            { count: 'exact' },
          )
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .range(from, from + PAGE_SIZE - 1),
        supabase
          .from('notifications')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', userId)
          .is('read_at', null),
      ])

      if (!active) return
      if (listResult.error || unreadResult.error) {
        setLoadError('Notifikasi gagal dimuat. Coba lagi.')
        setLoading(false)
        return
      }

      const nextTotal = listResult.count ?? 0
      const totalPages = Math.max(1, Math.ceil(nextTotal / PAGE_SIZE))
      if (page > totalPages) {
        setPage(totalPages)
        return
      }

      setItems((listResult.data ?? []) as Notification[])
      setTotal(nextTotal)
      setUnreadTotal(unreadResult.count ?? 0)
      setLoading(false)
    }

    void load().catch(() => {
      if (active) {
        setLoadError('Notifikasi gagal dimuat. Coba lagi.')
        setLoading(false)
      }
    })
    return () => {
      active = false
    }
  }, [userId, page, reloadKey])

  const markRead = async (id: string) => {
    if (!userId || busyId || markingAll) return
    setActionError('')
    setBusyId(id)
    try {
      const now = new Date().toISOString()
      const { data, error } = await supabase
        .from('notifications')
        .update({ read_at: now })
        .eq('id', id)
        .eq('user_id', userId)
        .is('read_at', null)
        .select('id')
      if (error) {
        setActionError(
          actionErrorMessage(error, 'Gagal menandai notifikasi. Coba lagi.'),
        )
        return
      }
      if ((data ?? []).length === 0) {
        setReloadKey((value) => value + 1)
        return
      }
      setItems((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, read_at: now } : item,
        ),
      )
      setUnreadTotal((prev) => Math.max(0, prev - 1))
    } catch (error) {
      setActionError(
        actionErrorMessage(error, 'Gagal menandai notifikasi. Coba lagi.'),
      )
    } finally {
      setBusyId(null)
    }
  }

  const markAllRead = async () => {
    if (!userId || markingAll || busyId) return
    setActionError('')
    setMarkingAll(true)
    try {
      const now = new Date().toISOString()
      const { data, error } = await supabase
        .from('notifications')
        .update({ read_at: now })
        .eq('user_id', userId)
        .is('read_at', null)
        .select('id')
      if (error) {
        setActionError(
          actionErrorMessage(error, 'Gagal menandai notifikasi. Coba lagi.'),
        )
        return
      }
      const updated = (data ?? []).length
      setItems((prev) =>
        prev.map((item) => (item.read_at ? item : { ...item, read_at: now })),
      )
      setUnreadTotal((prev) => Math.max(0, prev - updated))
    } catch (error) {
      setActionError(
        actionErrorMessage(error, 'Gagal menandai notifikasi. Coba lagi.'),
      )
    } finally {
      setMarkingAll(false)
    }
  }

  if (authLoading || (!userId && loading)) {
    return (
      <div className="mx-auto w-full max-w-3xl">
        <Spinner label="Memuat notifikasi..." />
      </div>
    )
  }

  if (loadError) {
    return (
      <div className="mx-auto w-full max-w-3xl">
        <header>
          <h1 className="text-2xl font-semibold tracking-tight text-text">
            Notifikasi Saya
          </h1>
          <p className="mt-1 text-sm text-text-muted">
            Kabar pembelian, langganan, dan masa aktif akunmu.
          </p>
        </header>
        <div
          role="alert"
          className="mt-6 rounded-lg border border-danger/30 bg-danger/5 p-6"
        >
          <p className="text-sm text-danger">{loadError}</p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="mt-4"
            onClick={() => setReloadKey((value) => value + 1)}
          >
            Coba lagi
          </Button>
        </div>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-3xl">
        <Spinner label="Memuat notifikasi..." />
      </div>
    )
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-text">
            Notifikasi Saya
          </h1>
          <p className="mt-1 text-sm text-text-muted">
            {unreadTotal > 0
              ? `${unreadTotal} notifikasi belum dibaca.`
              : 'Semua notifikasi sudah dibaca.'}
          </p>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => void markAllRead()}
          loading={markingAll}
          disabled={
            unreadTotal === 0 || loading || markingAll || busyId !== null
          }
        >
          Tandai semua dibaca
        </Button>
      </header>

      {actionError && (
        <div
          role="alert"
          className="rounded-md border border-danger/30 bg-danger/5 p-3 text-sm text-danger"
        >
          {actionError}
        </div>
      )}

      {total === 0 ? (
        <EmptyState
          title="Belum ada notifikasi"
          description="Kabar pembelian kursus, langganan, dan pengingat masa aktif akan muncul di sini."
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
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={item.read_at ? 'neutral' : 'info'}>
                        {item.read_at ? 'Dibaca' : 'Belum dibaca'}
                      </Badge>
                      <Badge tone="neutral">{typeLabel(item.type)}</Badge>
                      <time
                        dateTime={item.created_at}
                        className="text-xs text-text-muted"
                      >
                        {formatDateTime(item.created_at)}
                      </time>
                    </div>
                    <p className="mt-2 break-words font-medium text-text">
                      {item.title}
                    </p>
                    <p className="mt-1 whitespace-pre-line break-words text-sm text-text-muted">
                      {item.message}
                    </p>
                  </div>
                  {!item.read_at && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      loading={busyId === item.id}
                      disabled={markingAll || busyId !== null}
                      onClick={() => void markRead(item.id)}
                    >
                      Tandai dibaca
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>

          {totalPages > 1 && (
            <nav
              aria-label="Pagination notifikasi"
              className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4"
            >
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={page <= 1 || loading}
                onClick={() => setPage((value) => Math.max(1, value - 1))}
              >
                Sebelumnya
              </Button>
              <span className="text-sm text-text-muted">
                Halaman {page} dari {totalPages}
              </span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={page >= totalPages || loading}
                onClick={() => setPage((value) => value + 1)}
              >
                Berikutnya
              </Button>
            </nav>
          )}
        </>
      )}
    </div>
  )
}
