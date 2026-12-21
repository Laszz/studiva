import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { ArrowRight, CheckCircle, Clock } from '@phosphor-icons/react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { formatRupiah } from '../../lib/format'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Spinner } from '../../components/ui/Spinner'

type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info'

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

type OrderCourse = {
  title: string
  slug: string
}

type OrderStatus = {
  id: string
  status: 'pending' | 'paid' | 'failed' | 'expired' | 'cancelled' | string
  amount: number
  currency: string
  expires_at: string | null
  paid_at: string | null
  created_at: string
  course: OrderCourse | null
}

type RawOrder = {
  id: string
  status: string
  amount: number
  currency: string
  expires_at: string | null
  paid_at: string | null
  created_at: string
  courses: OrderCourse | OrderCourse[] | null
}

type SubscriptionPlan = {
  name: string
  price: number
  duration_days: number
}

type RawSubscription = {
  id: string
  status: string
  started_at: string
  expires_at: string
  created_at: string
  plans: SubscriptionPlan | SubscriptionPlan[] | null
}

type SubscriptionPayment = {
  id: string
  status: string
  amount: number
  created_at: string
  paid_at: string | null
}

type SubscriptionStatus = {
  id: string
  status: 'pending' | 'active' | 'expired' | 'cancelled' | string
  started_at: string
  expires_at: string
  created_at: string
  plan: SubscriptionPlan | null
  payment: SubscriptionPayment | null
}

const STATUS_INFO: Record<
  string,
  { label: string; tone: Tone; message: string }
> = {
  pending: {
    label: 'Menunggu pembayaran',
    tone: 'warning',
    message:
      'Selesaikan pembayaran di Midtrans. Akses kursus baru aktif setelah pembayaran terverifikasi oleh sistem.',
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
      'Pembayaran tidak berhasil. Akses kursus belum diberikan; kamu dapat mencoba lagi dari halaman kursus.',
  },
  expired: {
    label: 'Pembayaran kedaluwarsa',
    tone: 'danger',
    message:
      'Batas waktu pembayaran telah lewat. Akses kursus belum diberikan; buat pembayaran baru dari halaman kursus.',
  },
  cancelled: {
    label: 'Pembayaran dibatalkan',
    tone: 'neutral',
    message: 'Pembayaran dibatalkan. Akses kursus belum diberikan.',
  },
}

function getCourse(value: RawOrder['courses']): OrderCourse | null {
  if (!value) return null
  return Array.isArray(value) ? (value[0] ?? null) : value
}

function getPlan(value: RawSubscription['plans']): SubscriptionPlan | null {
  if (!value) return null
  return Array.isArray(value) ? (value[0] ?? null) : value
}

function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

function getSubscriptionInfo(subscription: SubscriptionStatus): {
  label: string
  tone: Tone
  message: string
} {
  if (subscription.status === 'pending') {
    return {
      label: 'Menunggu pembayaran',
      tone: 'warning',
      message:
        'Selesaikan pembayaran di Midtrans. Langganan baru aktif dan membuka akses setelah pembayaran terverifikasi oleh sistem.',
    }
  }
  if (subscription.status === 'active') {
    return {
      label: 'Langganan aktif',
      tone: 'success',
      message: `Pembayaran terverifikasi. Langganan aktif sampai ${formatDateTime(subscription.expires_at)}.`,
    }
  }
  if (subscription.status === 'expired') {
    return {
      label: 'Langganan kedaluwarsa',
      tone: 'danger',
      message:
        'Masa aktif langganan telah berakhir. Pilih paket untuk memperpanjang; progres belajar tetap tersimpan.',
    }
  }
  if (subscription.status === 'cancelled') {
    if (subscription.payment?.status === 'expired') {
      return {
        label: 'Pembayaran kedaluwarsa',
        tone: 'danger',
        message:
          'Batas waktu pembayaran telah lewat. Langganan belum aktif; pilih paket untuk membuat pembayaran baru.',
      }
    }
    if (subscription.payment?.status === 'failed') {
      return {
        label: 'Pembayaran gagal',
        tone: 'danger',
        message:
          'Pembayaran tidak berhasil. Langganan belum aktif; kamu dapat mencoba lagi dari halaman paket.',
      }
    }
    return {
      label: 'Pembayaran dibatalkan',
      tone: 'neutral',
      message: 'Pembayaran dibatalkan. Langganan belum aktif.',
    }
  }
  return {
    label: 'Status pembayaran',
    tone: 'neutral',
    message: 'Status pembayaran belum dapat ditampilkan.',
  }
}

export default function PaymentStatusPage() {
  const { orderId = '' } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const { session, loading: authLoading } = useAuth()
  const userId = session?.user.id

  const [order, setOrder] = useState<OrderStatus | null>(null)
  const [subscription, setSubscription] = useState<SubscriptionStatus | null>(
    null,
  )
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notFound, setNotFound] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    if (authLoading) return
    if (!userId) {
      navigate('/masuk', {
        replace: true,
        state: { from: `${location.pathname}${location.search}` },
      })
      return
    }

    let active = true
    let timer: number | undefined
    let firstLoad = true

    const load = async () => {
      if (firstLoad) {
        firstLoad = false
        setLoading(true)
        setError('')
        setNotFound(false)
        setOrder(null)
        setSubscription(null)
      }

      if (!UUID_RE.test(orderId)) {
        setNotFound(true)
        setLoading(false)
        return
      }

      const { data, error: queryError } = await supabase
        .from('orders')
        .select(
          'id, status, amount, currency, expires_at, paid_at, created_at, courses(title, slug)',
        )
        .eq('id', orderId)
        .maybeSingle()

      if (!active) return

      if (queryError) {
        setError('Status pembayaran gagal dimuat. Coba lagi.')
        setLoading(false)
        return
      }

      if (data) {
        const raw = data as RawOrder
        const mapped: OrderStatus = {
          id: raw.id,
          status: raw.status,
          amount: raw.amount,
          currency: raw.currency,
          expires_at: raw.expires_at,
          paid_at: raw.paid_at,
          created_at: raw.created_at,
          course: getCourse(raw.courses),
        }
        setOrder(mapped)
        setSubscription(null)
        setLoading(false)

        if (mapped.status === 'pending' && active) {
          timer = window.setTimeout(() => {
            void load()
          }, 4000)
        }
        return
      }

      const { data: subData, error: subError } = await supabase
        .from('subscriptions')
        .select(
          'id, status, started_at, expires_at, created_at, plans(name, price, duration_days)',
        )
        .eq('id', orderId)
        .maybeSingle()

      if (!active) return

      if (subError) {
        setError('Status pembayaran gagal dimuat. Coba lagi.')
        setLoading(false)
        return
      }
      if (!subData) {
        setNotFound(true)
        setLoading(false)
        return
      }

      const rawSub = subData as RawSubscription
      const { data: paymentData, error: paymentError } = await supabase
        .from('payments')
        .select('id, status, amount, created_at, paid_at')
        .eq('subscription_id', rawSub.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()

      if (!active) return

      if (paymentError) {
        setError('Status pembayaran gagal dimuat. Coba lagi.')
        setLoading(false)
        return
      }

      const mappedSub: SubscriptionStatus = {
        id: rawSub.id,
        status: rawSub.status,
        started_at: rawSub.started_at,
        expires_at: rawSub.expires_at,
        created_at: rawSub.created_at,
        plan: getPlan(rawSub.plans),
        payment: (paymentData as SubscriptionPayment | null) ?? null,
      }
      setSubscription(mappedSub)
      setOrder(null)
      setLoading(false)

      if (mappedSub.status === 'pending' && active) {
        timer = window.setTimeout(() => {
          void load()
        }, 4000)
      }
    }

    void load()
    return () => {
      active = false
      if (timer) window.clearTimeout(timer)
    }
  }, [
    orderId,
    userId,
    authLoading,
    navigate,
    location.pathname,
    location.search,
    reloadKey,
  ])

  if (authLoading) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-16">
        <Spinner label="Memuat status pembayaran…" />
      </div>
    )
  }

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-16">
        <Spinner label="Memuat status pembayaran…" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-16">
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

  if (notFound || (!order && !subscription)) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-16">
        <div className="rounded-lg border border-border bg-surface p-8 text-center">
          <h1 className="text-xl font-semibold text-text">
            Pesanan tidak ditemukan
          </h1>
          <p className="mt-2 text-sm text-text-muted">
            Pesanan ini tidak tersedia untuk akun kamu.
          </p>
          <Link
            to="/katalog"
            className="mt-5 inline-flex h-10 items-center justify-center rounded-md bg-primary-strong px-4 text-sm font-medium text-white hover:bg-primary"
          >
            Kembali ke katalog
          </Link>
        </div>
      </div>
    )
  }

  if (subscription) {
    const info = getSubscriptionInfo(subscription)
    const detailBoxClass =
      info.tone === 'success'
        ? 'border-success/30 bg-success/5 text-text'
        : info.tone === 'warning'
          ? 'border-warning/30 bg-warning/5 text-text'
          : info.tone === 'danger'
            ? 'border-danger/30 bg-danger/5 text-text'
            : 'border-border bg-canvas text-text'

    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-8 sm:py-12">
        <div className="rounded-lg border border-border bg-surface p-6 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-2xl font-semibold tracking-tight text-text">
              Status Pembayaran Langganan
            </h1>
            <Badge tone={info.tone}>{info.label}</Badge>
          </div>

          <div className="mt-6 rounded-md border border-border bg-canvas/60 p-4">
            <p className="text-xs text-text-muted">Paket</p>
            <p className="mt-1 break-words text-base font-semibold text-text">
              {subscription.plan?.name ?? 'Paket Langganan Studiva'}
            </p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <p className="text-xs text-text-muted">Nominal</p>
                <p className="mt-1 text-xl font-semibold text-text">
                  {formatRupiah(
                    subscription.payment?.amount ??
                      subscription.plan?.price ??
                      0,
                  )}
                </p>
              </div>
              {subscription.plan && (
                <div>
                  <p className="text-xs text-text-muted">Durasi paket</p>
                  <p className="mt-1 text-base font-semibold text-text">
                    {subscription.plan.duration_days} hari
                  </p>
                </div>
              )}
            </div>
          </div>

          <div
            className={`mt-5 flex items-start gap-3 rounded-md border p-4 text-sm ${detailBoxClass}`}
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
            ) : null}
            <div>
              <p>{info.message}</p>
              {subscription.status === 'pending' && (
                <p className="mt-1 text-xs text-text-muted">
                  Halaman ini memperbarui status secara otomatis. Langganan
                  belum membuka akses sebelum verifikasi.
                </p>
              )}
              {subscription.status === 'active' && (
                <p className="mt-1 text-xs text-text-muted">
                  Perpanjangan dilakukan manual; tidak ada perpanjangan
                  otomatis.
                </p>
              )}
            </div>
          </div>

          <dl className="mt-6 space-y-2 border-t border-border pt-4 text-xs text-text-muted">
            <div className="flex flex-wrap justify-between gap-2">
              <dt>Nomor langganan</dt>
              <dd className="break-all font-mono text-text">
                {subscription.id}
              </dd>
            </div>
            <div className="flex flex-wrap justify-between gap-2">
              <dt>Dibuat</dt>
              <dd className="text-text">
                {formatDateTime(subscription.created_at)}
              </dd>
            </div>
            {subscription.status === 'active' && (
              <>
                <div className="flex flex-wrap justify-between gap-2">
                  <dt>Mulai aktif</dt>
                  <dd className="text-text">
                    {formatDateTime(subscription.started_at)}
                  </dd>
                </div>
                <div className="flex flex-wrap justify-between gap-2">
                  <dt>Aktif sampai</dt>
                  <dd className="text-text">
                    {formatDateTime(subscription.expires_at)}
                  </dd>
                </div>
              </>
            )}
            {subscription.payment?.paid_at && (
              <div className="flex flex-wrap justify-between gap-2">
                <dt>Dibayar</dt>
                <dd className="text-text">
                  {formatDateTime(subscription.payment.paid_at)}
                </dd>
              </div>
            )}
          </dl>

          <div className="mt-6 flex flex-wrap gap-3">
            {subscription.status === 'active' ? (
              <>
                <Link
                  to="/siswa"
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-md bg-primary-strong px-4 text-sm font-medium text-white transition-colors hover:bg-primary"
                >
                  Ke dasbor siswa
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
                <Link
                  to="/langganan"
                  className="inline-flex h-10 items-center justify-center rounded-md border border-border bg-surface px-4 text-sm font-medium text-text transition-colors hover:bg-surface-muted/30"
                >
                  Lihat paket
                </Link>
              </>
            ) : (
              <Link
                to="/langganan"
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-md bg-primary-strong px-4 text-sm font-medium text-white transition-colors hover:bg-primary"
              >
                {subscription.status === 'pending'
                  ? 'Kembali ke paket'
                  : 'Coba lagi'}
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>
      </div>
    )
  }

  if (!order) return null

  const info = STATUS_INFO[order.status] ?? {
    label: 'Status pembayaran',
    tone: 'neutral' as Tone,
    message: 'Status pembayaran belum dapat ditampilkan.',
  }
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8 sm:py-12">
      <div className="rounded-lg border border-border bg-surface p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-tight text-text">
            Status Pembayaran
          </h1>
          <Badge tone={info.tone}>{info.label}</Badge>
        </div>

        <div className="mt-6 rounded-md border border-border bg-canvas/60 p-4">
          <p className="text-xs text-text-muted">Kursus</p>
          <p className="mt-1 break-words text-base font-semibold text-text">
            {order.course?.title ?? 'Kursus Studiva'}
          </p>
          <p className="mt-3 text-xs text-text-muted">Nominal</p>
          <p className="mt-1 text-xl font-semibold text-text">
            {formatRupiah(order.amount)}
          </p>
        </div>

        <div
          className={`mt-5 flex items-start gap-3 rounded-md border p-4 text-sm ${
            order.status === 'paid'
              ? 'border-success/30 bg-success/5 text-text'
              : order.status === 'pending'
                ? 'border-warning/30 bg-warning/5 text-text'
                : 'border-danger/30 bg-danger/5 text-text'
          }`}
        >
          {order.status === 'paid' ? (
            <CheckCircle
              size={20}
              className="mt-0.5 shrink-0 text-success"
              aria-hidden="true"
            />
          ) : order.status === 'pending' ? (
            <Clock
              size={20}
              className="mt-0.5 shrink-0 text-warning"
              aria-hidden="true"
            />
          ) : null}
          <div>
            <p>{info.message}</p>
            {order.status === 'pending' && (
              <p className="mt-1 text-xs text-text-muted">
                Halaman ini memperbarui status secara otomatis. Akses kursus
                baru aktif setelah verifikasi.
              </p>
            )}
          </div>
        </div>

        <dl className="mt-6 space-y-2 border-t border-border pt-4 text-xs text-text-muted">
          <div className="flex flex-wrap justify-between gap-2">
            <dt>Nomor pesanan</dt>
            <dd className="break-all font-mono text-text">{order.id}</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-2">
            <dt>Dibuat</dt>
            <dd className="text-text">{formatDateTime(order.created_at)}</dd>
          </div>
          {order.paid_at && (
            <div className="flex flex-wrap justify-between gap-2">
              <dt>Dibayar</dt>
              <dd className="text-text">{formatDateTime(order.paid_at)}</dd>
            </div>
          )}
        </dl>

        <div className="mt-6 flex flex-wrap gap-3">
          {order.status === 'paid' ? (
            <>
              <Link
                to="/siswa"
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-md bg-primary-strong px-4 text-sm font-medium text-white transition-colors hover:bg-primary"
              >
                Ke dasbor siswa
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
              {order.course?.slug && (
                <Link
                  to={`/kursus/${order.course.slug}`}
                  className="inline-flex h-10 items-center justify-center rounded-md border border-border bg-surface px-4 text-sm font-medium text-text transition-colors hover:bg-surface-muted/30"
                >
                  Lihat kursus
                </Link>
              )}
            </>
          ) : order.course?.slug ? (
            <Link
              to={`/kursus/${order.course.slug}`}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-md bg-primary-strong px-4 text-sm font-medium text-white transition-colors hover:bg-primary"
            >
              {order.status === 'pending' ? 'Kembali ke kursus' : 'Coba lagi'}
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          ) : null}
        </div>
      </div>
    </div>
  )
}
