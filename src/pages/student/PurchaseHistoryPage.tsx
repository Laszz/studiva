import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import {
  ArrowClockwise,
  ArrowRight,
  CaretDown,
  CheckCircle,
  Clock,
  WarningCircle,
} from '@phosphor-icons/react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { formatRupiah } from '../../lib/format'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Spinner } from '../../components/ui/Spinner'

type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info'
type OrderStatus = 'pending' | 'paid' | 'expired' | 'failed' | 'cancelled'
type FilterKey = 'all' | OrderStatus
type PaymentStatus = 'pending' | 'paid' | 'failed' | 'expired'

type PaymentItem = {
  id: string
  status: PaymentStatus | string
  provider: string
  amount: number
  currency: string
  created_at: string
  paid_at: string | null
}

type OrderCourse = {
  id: string
  title: string
  slug: string
  status: string
  available: boolean
}

type PurchaseOrder = {
  id: string
  status: OrderStatus | string
  amount: number
  currency: string
  created_at: string
  expires_at: string | null
  paid_at: string | null
  course: OrderCourse
  can_retry: boolean
  payments: PaymentItem[]
}

type HistoryResponse = {
  items: PurchaseOrder[]
  total: number
  page: number
  page_size: number
  total_pages: number
  counts: Record<FilterKey, number>
}

const PAGE_SIZE = 6

const filters: { key: FilterKey; label: string }[] = [
  { key: 'all', label: 'Semua' },
  { key: 'pending', label: 'Menunggu' },
  { key: 'paid', label: 'Berhasil' },
  { key: 'failed', label: 'Gagal' },
  { key: 'expired', label: 'Kedaluwarsa' },
  { key: 'cancelled', label: 'Dibatalkan' },
]

const ORDER_STATUS: Record<
  string,
  { label: string; tone: Tone; message: string }
> = {
  pending: {
    label: 'Menunggu pembayaran',
    tone: 'warning',
    message:
      'Selesaikan pembayaran sebelum batas waktu. Akses kursus baru aktif setelah pembayaran terverifikasi.',
  },
  paid: {
    label: 'Pembayaran berhasil',
    tone: 'success',
    message: 'Pembayaran terverifikasi. Akses kursus sudah aktif.',
  },
  failed: {
    label: 'Pembayaran gagal',
    tone: 'danger',
    message:
      'Pembayaran tidak berhasil. Akses kursus belum diberikan; kamu dapat mencoba bayar ulang.',
  },
  expired: {
    label: 'Pembayaran kedaluwarsa',
    tone: 'danger',
    message:
      'Batas waktu pembayaran telah lewat. Akses kursus belum diberikan; kamu dapat mencoba bayar ulang.',
  },
  cancelled: {
    label: 'Pembayaran dibatalkan',
    tone: 'neutral',
    message: 'Pembayaran dibatalkan. Akses kursus belum diberikan.',
  },
}

const PAYMENT_STATUS: Record<string, { label: string; tone: Tone }> = {
  pending: { label: 'Menunggu pembayaran', tone: 'warning' },
  paid: { label: 'Berhasil', tone: 'success' },
  failed: { label: 'Gagal', tone: 'danger' },
  expired: { label: 'Kedaluwarsa', tone: 'danger' },
}

function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

export default function PurchaseHistoryPage() {
  const { profile, loading: authLoading } = useAuth()
  const userId = profile?.id
  const navigate = useNavigate()
  const location = useLocation()

  const [data, setData] = useState<HistoryResponse | null>(null)
  const [filter, setFilter] = useState<FilterKey>('all')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [retryingId, setRetryingId] = useState<string | null>(null)
  const [retryError, setRetryError] = useState<{
    orderId: string
    message: string
  } | null>(null)

  useEffect(() => {
    if (!userId) return
    let active = true

    const load = async () => {
      setLoading(true)
      setError('')
      try {
        const { data: result, error: rpcError } = await supabase.rpc(
          'student_purchase_history',
          {
            p_status: filter === 'all' ? null : filter,
            p_page: page,
            p_page_size: PAGE_SIZE,
          },
        )
        if (!active) return
        if (rpcError || !result) {
          setError('Riwayat pembelian gagal dimuat. Coba lagi.')
          return
        }
        const next = result as HistoryResponse
        if (next.total_pages > 0 && page > next.total_pages) {
          setPage(next.total_pages)
          return
        }
        setData(next)
      } catch {
        if (active) setError('Riwayat pembelian gagal dimuat. Coba lagi.')
      } finally {
        if (active) setLoading(false)
      }
    }

    void load()
    return () => {
      active = false
    }
  }, [userId, filter, page, reloadKey])

  const changeFilter = (next: FilterKey) => {
    setRetryError(null)
    setFilter(next)
    setPage(1)
  }

  const handleRetry = async (order: PurchaseOrder) => {
    if (retryingId) return
    setRetryError(null)
    setRetryingId(order.id)
    try {
      const { data: invoked, error: invokeError } =
        await supabase.functions.invoke('create-payment', {
          body: { course_id: order.course.id },
        })

      if (invokeError) {
        let message = 'Gagal membuat pembayaran ulang. Coba lagi.'
        const context = (
          invokeError as { context?: Response & { status?: number } }
        ).context
        if (context?.status === 401) {
          navigate('/masuk', {
            state: { from: `${location.pathname}${location.search}` },
          })
          return
        }
        try {
          const parsed = context
            ? await context.clone().json()
            : (null as { message?: string } | null)
          if (parsed?.message) message = parsed.message
        } catch {
          // pakai pesan umum
        }
        setRetryError({ orderId: order.id, message })
        return
      }

      const redirectUrl = (invoked as { redirect_url?: string } | null)
        ?.redirect_url
      if (!redirectUrl) {
        setRetryError({
          orderId: order.id,
          message: 'Gagal membuat pembayaran ulang. Coba lagi.',
        })
        return
      }
      window.location.assign(redirectUrl)
    } catch {
      setRetryError({
        orderId: order.id,
        message: 'Tidak dapat terhubung ke server. Coba lagi.',
      })
    } finally {
      setRetryingId(null)
    }
  }

  if (authLoading || (!userId && loading)) {
    return (
      <div className="mx-auto w-full max-w-4xl">
        <Spinner label="Memuat riwayat pembelian…" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="mx-auto w-full max-w-4xl">
        <div
          role="alert"
          className="rounded-lg border border-danger/30 bg-danger/5 p-6"
        >
          <p className="text-sm text-danger">{error}</p>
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

  if (loading || !data) {
    return (
      <div className="mx-auto w-full max-w-4xl">
        <Spinner label="Memuat riwayat pembelian…" />
      </div>
    )
  }

  const totalAll = data.counts.all ?? 0
  const orders = data.items ?? []

  return (
    <div className="mx-auto w-full max-w-4xl">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-text">
          Riwayat Pembelian
        </h1>
        <p className="mt-1 text-sm text-text-muted">
          Lihat status pesanan dan pembayaran, lalu coba lagi transaksi yang
          gagal atau kedaluwarsa.
        </p>
        <p className="mt-3 text-sm text-text-muted">
          Butuh bantuan atau ingin mengajukan refund manual?{' '}
          <Link
            to="/bantuan"
            className="font-medium text-primary-strong underline-offset-4 hover:underline"
          >
            Buka halaman Bantuan
          </Link>
          .
        </p>
      </div>

      {totalAll === 0 ? (
        <EmptyState
          title="Belum ada riwayat pembelian"
          description="Transaksi pembelian kursus yang kamu buat akan tampil di sini."
          action={
            <Link
              to="/katalog"
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-md bg-primary-strong px-4 text-sm font-medium text-white transition-colors hover:bg-primary"
            >
              Jelajahi katalog
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          }
        />
      ) : (
        <>
          <div
            role="group"
            aria-label="Filter status pesanan"
            className="flex flex-wrap gap-2"
          >
            {filters.map((item) => {
              const active = filter === item.key
              const count = data.counts[item.key] ?? 0
              return (
                <button
                  key={item.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => changeFilter(item.key)}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-sm font-medium transition-colors ${
                    active
                      ? 'border-primary-strong bg-primary-strong text-white'
                      : 'border-border bg-surface text-text hover:bg-surface-muted/30'
                  }`}
                >
                  {item.label}
                  <span
                    className={`text-xs ${active ? 'text-white/80' : 'text-text-muted'}`}
                  >
                    {count}
                  </span>
                </button>
              )
            })}
          </div>

          {orders.length === 0 ? (
            <div className="mt-5">
              <EmptyState
                title="Tidak ada transaksi dengan status ini"
                description="Coba pilih filter status lain untuk melihat riwayat pembelian."
                action={
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => changeFilter('all')}
                  >
                    Lihat semua transaksi
                  </Button>
                }
              />
            </div>
          ) : (
            <ul className="mt-5 space-y-4">
              {orders.map((order) => {
                const info = ORDER_STATUS[order.status] ?? {
                  label: 'Status pembayaran',
                  tone: 'neutral' as Tone,
                  message: 'Status pembayaran belum dapat ditampilkan.',
                }
                const courseAvailable =
                  order.course.available && order.course.status === 'published'
                const retrying = retryingId === order.id
                const orderRetryError =
                  retryError?.orderId === order.id ? retryError.message : ''

                return (
                  <li
                    key={order.id}
                    className="rounded-lg border border-border bg-surface p-5 shadow-sm sm:p-6"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs text-text-muted">Kursus</p>
                        <h2 className="mt-1 break-words text-base font-semibold text-text">
                          {order.course.title}
                        </h2>
                      </div>
                      <Badge tone={info.tone}>{info.label}</Badge>
                    </div>

                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      <div>
                        <p className="text-xs text-text-muted">Nominal</p>
                        <p className="mt-1 text-lg font-semibold text-text">
                          {formatRupiah(order.amount)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-text-muted">Dibuat</p>
                        <p className="mt-1 text-sm text-text">
                          {formatDateTime(order.created_at)}
                        </p>
                      </div>
                    </div>

                    <div
                      className={`mt-4 flex items-start gap-3 rounded-md border p-4 text-sm ${
                        info.tone === 'success'
                          ? 'border-success/30 bg-success/5 text-text'
                          : info.tone === 'warning'
                            ? 'border-warning/30 bg-warning/5 text-text'
                            : info.tone === 'danger'
                              ? 'border-danger/30 bg-danger/5 text-text'
                              : 'border-border bg-canvas text-text'
                      }`}
                    >
                      {info.tone === 'success' ? (
                        <CheckCircle
                          size={20}
                          className="mt-0.5 shrink-0 text-success"
                          aria-hidden="true"
                        />
                      ) : info.tone === 'warning' ? (
                        <Clock
                          size={20}
                          className="mt-0.5 shrink-0 text-warning"
                          aria-hidden="true"
                        />
                      ) : info.tone === 'danger' ? (
                        <WarningCircle
                          size={20}
                          className="mt-0.5 shrink-0 text-danger"
                          aria-hidden="true"
                        />
                      ) : null}
                      <div>
                        <p>{info.message}</p>
                        {order.status === 'pending' && order.expires_at && (
                          <p className="mt-1 text-xs text-text-muted">
                            Bayar sebelum {formatDateTime(order.expires_at)}.
                          </p>
                        )}
                        {order.status === 'paid' && !courseAvailable && (
                          <p className="mt-1 text-xs text-text-muted">
                            Kursus sedang tidak tersedia untuk dibuka.
                          </p>
                        )}
                      </div>
                    </div>

                    {orderRetryError && (
                      <div
                        role="alert"
                        className="mt-4 rounded-md border border-danger/30 bg-danger/5 p-3 text-sm text-danger"
                      >
                        {orderRetryError}
                      </div>
                    )}

                    <div className="mt-4 flex flex-wrap gap-2">
                      {order.can_retry && (
                        <Button
                          type="button"
                          size="sm"
                          loading={retrying}
                          disabled={Boolean(retryingId)}
                          onClick={() => void handleRetry(order)}
                        >
                          {!retrying && (
                            <ArrowClockwise size={16} aria-hidden="true" />
                          )}
                          Bayar ulang
                        </Button>
                      )}
                      {order.status === 'paid' && courseAvailable && (
                        <Link
                          to={`/kursus/${order.course.slug}`}
                          className="inline-flex h-9 items-center justify-center rounded-md border border-border bg-surface px-3 text-sm font-medium text-text transition-colors hover:bg-surface-muted/30"
                        >
                          Lihat kursus
                        </Link>
                      )}
                      {order.status === 'paid' && (
                        <Link
                          to="/siswa/kursus"
                          className="inline-flex h-9 items-center justify-center rounded-md border border-border bg-surface px-3 text-sm font-medium text-text transition-colors hover:bg-surface-muted/30"
                        >
                          Kursus saya
                        </Link>
                      )}
                      {order.status !== 'paid' &&
                        !order.can_retry &&
                        courseAvailable && (
                          <Link
                            to={`/kursus/${order.course.slug}`}
                            className="inline-flex h-9 items-center justify-center rounded-md border border-border bg-surface px-3 text-sm font-medium text-text transition-colors hover:bg-surface-muted/30"
                          >
                            Lihat kursus
                          </Link>
                        )}
                    </div>

                    <details className="group mt-4 border-t border-border pt-4">
                      <summary className="flex cursor-pointer items-center gap-1.5 text-sm font-medium text-primary-strong">
                        Lihat detail pesanan
                        <CaretDown
                          size={16}
                          className="transition-transform group-open:rotate-180"
                          aria-hidden="true"
                        />
                      </summary>

                      <dl className="mt-4 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
                        <div className="min-w-0">
                          <dt className="text-xs text-text-muted">
                            Nomor pesanan
                          </dt>
                          <dd className="mt-1 break-all font-mono text-xs text-text">
                            {order.id}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-text-muted">
                            Status pesanan
                          </dt>
                          <dd className="mt-1 text-text">{info.label}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-text-muted">Dibuat</dt>
                          <dd className="mt-1 text-text">
                            {formatDateTime(order.created_at)}
                          </dd>
                        </div>
                        {order.expires_at && (
                          <div>
                            <dt className="text-xs text-text-muted">
                              Batas pembayaran
                            </dt>
                            <dd className="mt-1 text-text">
                              {formatDateTime(order.expires_at)}
                            </dd>
                          </div>
                        )}
                        {order.paid_at && (
                          <div>
                            <dt className="text-xs text-text-muted">
                              Dibayar
                            </dt>
                            <dd className="mt-1 text-text">
                              {formatDateTime(order.paid_at)}
                            </dd>
                          </div>
                        )}
                      </dl>

                      <div className="mt-4">
                        <p className="text-xs font-medium text-text-muted">
                          Pembayaran
                        </p>
                        {order.payments.length === 0 ? (
                          <p className="mt-2 text-sm text-text-muted">
                            Belum ada transaksi pembayaran.
                          </p>
                        ) : (
                          <ul className="mt-2 space-y-2">
                            {order.payments.map((payment, index) => {
                              const paymentInfo =
                                PAYMENT_STATUS[payment.status] ?? {
                                  label: 'Status pembayaran',
                                  tone: 'neutral' as Tone,
                                }
                              return (
                                <li
                                  key={payment.id}
                                  className="rounded-md border border-border bg-canvas/60 p-3"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <p className="text-sm font-medium text-text">
                                      Pembayaran{' '}
                                      {order.payments.length - index}
                                    </p>
                                    <Badge tone={paymentInfo.tone}>
                                      {paymentInfo.label}
                                    </Badge>
                                  </div>
                                  <p className="mt-2 text-sm text-text">
                                    {formatRupiah(payment.amount)}
                                  </p>
                                  <p className="mt-1 text-xs text-text-muted">
                                    Dibuat {formatDateTime(payment.created_at)}
                                    {payment.paid_at
                                      ? ` · Dibayar ${formatDateTime(payment.paid_at)}`
                                      : ''}
                                  </p>
                                </li>
                              )
                            })}
                          </ul>
                        )}
                      </div>
                    </details>
                  </li>
                )
              })}
            </ul>
          )}

          {orders.length > 0 && data.total_pages > 1 && (
            <nav
              aria-label="Pagination riwayat pembelian"
              className="mt-6 flex flex-wrap items-center justify-between gap-3"
            >
              <p className="text-sm text-text-muted">
                Halaman {data.page} dari {data.total_pages} · Total{' '}
                {data.total} pesanan
              </p>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((value) => value - 1)}
                >
                  Sebelumnya
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={page >= data.total_pages}
                  onClick={() => setPage((value) => value + 1)}
                >
                  Berikutnya
                </Button>
              </div>
            </nav>
          )}
        </>
      )}
    </div>
  )
}
