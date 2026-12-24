import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import {
  ArrowClockwise,
  ArrowRight,
  CheckCircle,
  Clock,
  ShieldCheck,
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

type PlanSummary = {
  id: string
  name: string
  description: string | null
  price: number
  duration_days: number
}

type PaymentSummary = {
  id: string
  status: string
  amount: number
  currency: string
  created_at: string
  paid_at: string | null
}

type SubscriptionItem = {
  id: string
  status: string
  started_at: string
  expires_at: string
  created_at: string
  plan: {
    id: string
    name: string
    duration_days: number
    price: number
  }
  payment: PaymentSummary | null
}

type CurrentSubscription = {
  state: 'active' | 'pending' | 'expired' | 'none'
  id?: string
  started_at?: string
  expires_at?: string
  created_at?: string
  plan_name?: string
}

type PendingSubscription = {
  id: string
  started_at: string
  expires_at: string
  created_at: string
  plan_name: string
}

type SubscriptionsResponse = {
  server_now: string
  current: CurrentSubscription
  pending: PendingSubscription | null
  items: SubscriptionItem[]
  plans: PlanSummary[]
}

const SUB_STATUS: Record<string, { label: string; tone: Tone }> = {
  active: { label: 'Aktif', tone: 'success' },
  pending: { label: 'Menunggu pembayaran', tone: 'warning' },
  expired: { label: 'Kedaluwarsa', tone: 'danger' },
  cancelled: { label: 'Dibatalkan', tone: 'neutral' },
}

const PAYMENT_STATUS: Record<string, { label: string; tone: Tone }> = {
  pending: { label: 'Menunggu pembayaran', tone: 'warning' },
  paid: { label: 'Pembayaran berhasil', tone: 'success' },
  failed: { label: 'Pembayaran gagal', tone: 'danger' },
  expired: { label: 'Pembayaran kedaluwarsa', tone: 'danger' },
}

function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

export default function StudentSubscriptionsPage() {
  const { profile, loading: authLoading } = useAuth()
  const userId = profile?.id
  const navigate = useNavigate()
  const location = useLocation()

  const [data, setData] = useState<SubscriptionsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [buyingId, setBuyingId] = useState<string | null>(null)
  const [buyError, setBuyError] = useState<{
    planId: string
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
          'student_subscriptions',
        )
        if (!active) return
        if (rpcError || !result) {
          setError('Langganan gagal dimuat. Coba lagi.')
          return
        }
        setData(result as SubscriptionsResponse)
      } catch {
        if (active) setError('Langganan gagal dimuat. Coba lagi.')
      } finally {
        if (active) setLoading(false)
      }
    }

    void load()
    return () => {
      active = false
    }
  }, [userId, reloadKey])

  const handleRenew = async (plan: PlanSummary) => {
    if (buyingId || data?.pending) return
    setBuyError(null)
    setBuyingId(plan.id)
    try {
      const { data: invoked, error: invokeError } =
        await supabase.functions.invoke('create-payment', {
          body: { plan_id: plan.id },
        })

      if (invokeError) {
        let message = 'Gagal membuat pembayaran. Coba lagi.'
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
        setBuyError({ planId: plan.id, message })
        return
      }

      const redirectUrl = (invoked as { redirect_url?: string } | null)
        ?.redirect_url
      if (!redirectUrl) {
        setBuyError({
          planId: plan.id,
          message: 'Gagal membuat pembayaran. Coba lagi.',
        })
        return
      }
      window.location.assign(redirectUrl)
    } catch {
      setBuyError({
        planId: plan.id,
        message: 'Tidak dapat terhubung ke server. Coba lagi.',
      })
    } finally {
      setBuyingId(null)
    }
  }

  if (authLoading || (!userId && loading)) {
    return (
      <div className="mx-auto w-full max-w-4xl">
        <Spinner label="Memuat langganan..." />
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
        <Spinner label="Memuat langganan..." />
      </div>
    )
  }

  const current = data.current
  const pending = data.pending
  const items = data.items ?? []
  const plans = data.plans ?? []
  const activeState = current.state === 'active'
  const daysLeft =
    activeState && current.expires_at
      ? Math.max(
          0,
          Math.ceil(
            (new Date(current.expires_at).getTime() -
              new Date(data.server_now).getTime()) /
              86400000,
          ),
        )
      : null

  return (
    <div className="mx-auto w-full max-w-4xl space-y-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-text">
          Langganan Saya
        </h1>
        <p className="mt-1 text-sm text-text-muted">
          Pantau masa aktif, perpanjang secara manual, dan lihat riwayat
          langgananmu.
        </p>
      </header>

      <section
        aria-labelledby="status-langganan-heading"
        className="rounded-lg border border-border bg-surface p-5 shadow-sm sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2
              id="status-langganan-heading"
              className="text-base font-semibold text-text"
            >
              Status langganan
            </h2>
            <p className="mt-1 text-sm text-text-muted">
              Status dan masa aktif dihitung menggunakan waktu server.
            </p>
          </div>
          {activeState ? (
            <Badge tone="success">Aktif</Badge>
          ) : current.state === 'pending' ? (
            <Badge tone="warning">Menunggu pembayaran</Badge>
          ) : current.state === 'expired' ? (
            <Badge tone="danger">Kedaluwarsa</Badge>
          ) : (
            <Badge tone="neutral">Belum berlangganan</Badge>
          )}
        </div>

        {activeState ? (
          <>
            <div className="mt-5 grid gap-4 sm:grid-cols-3">
              <div>
                <p className="text-xs text-text-muted">Paket</p>
                <p className="mt-1 break-words font-semibold text-text">
                  {current.plan_name || 'Paket langganan'}
                </p>
              </div>
              <div>
                <p className="text-xs text-text-muted">Aktif sejak</p>
                <p className="mt-1 text-sm text-text">
                  {current.started_at
                    ? formatDateTime(current.started_at)
                    : '-'}
                </p>
              </div>
              <div>
                <p className="text-xs text-text-muted">Berlaku sampai</p>
                <p className="mt-1 text-sm font-medium text-text">
                  {current.expires_at
                    ? formatDateTime(current.expires_at)
                    : '-'}
                </p>
              </div>
            </div>

            {daysLeft !== null && daysLeft <= 7 && (
              <div
                role="status"
                className="mt-5 flex items-start gap-2 rounded-md border border-warning/30 bg-warning/5 p-3 text-sm text-text"
              >
                <Clock
                  size={18}
                  className="mt-0.5 shrink-0 text-warning"
                  aria-hidden="true"
                />
                <p>
                  Masa aktif berakhir dalam {daysLeft} hari. Perpanjang sebelum
                  kedaluwarsa agar durasi paket ditambahkan ke tanggal
                  berakhir saat ini.
                </p>
              </div>
            )}
          </>
        ) : current.state === 'pending' && current.id ? (
          <div className="mt-5">
            <p className="text-sm text-text">
              Paket{' '}
              <span className="font-semibold">
                {current.plan_name || 'langganan'}
              </span>{' '}
              menunggu pembayaran. Masa aktif dimulai setelah pembayaran
              terverifikasi.
            </p>
            <Link
              to={`/pembayaran/${current.id}`}
              className="mt-4 inline-flex h-10 items-center justify-center gap-1.5 rounded-md bg-primary-strong px-4 text-sm font-medium text-white transition-colors hover:bg-primary"
            >
              Lihat status pembayaran
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        ) : current.state === 'expired' ? (
          <div className="mt-5">
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <p className="text-xs text-text-muted">Paket terakhir</p>
                <p className="mt-1 break-words font-semibold text-text">
                  {current.plan_name || 'Paket langganan'}
                </p>
              </div>
              <div>
                <p className="text-xs text-text-muted">Mulai</p>
                <p className="mt-1 text-sm text-text">
                  {current.started_at
                    ? formatDateTime(current.started_at)
                    : '-'}
                </p>
              </div>
              <div>
                <p className="text-xs text-text-muted">Berakhir</p>
                <p className="mt-1 text-sm font-medium text-text">
                  {current.expires_at
                    ? formatDateTime(current.expires_at)
                    : '-'}
                </p>
              </div>
            </div>
            <p className="mt-4 text-sm text-text-muted">
              Akses kursus langganan sudah ditutup. Pilih paket di bawah untuk
              memulai periode baru.
            </p>
          </div>
        ) : (
          <p className="mt-5 text-sm text-text-muted">
            Kamu belum memiliki langganan. Pilih paket di bawah untuk mulai
            berlangganan.
          </p>
        )}

        <div className="mt-5 flex items-start gap-2 border-t border-border pt-4 text-sm text-text-muted">
          <ShieldCheck
            size={18}
            className="mt-0.5 shrink-0 text-primary-strong"
            aria-hidden="true"
          />
          <p>
            Progres belajar dan riwayat kursusmu tetap tersimpan meskipun
            langganan berakhir.
          </p>
        </div>
      </section>

      <section aria-labelledby="paket-langganan-heading">
        <div>
          <h2
            id="paket-langganan-heading"
            className="text-lg font-semibold text-text"
          >
            {activeState ? 'Perpanjang langganan' : 'Pilih paket langganan'}
          </h2>
          <p className="mt-1 text-sm text-text-muted">
            {activeState
              ? 'Perpanjangan sebelum kedaluwarsa menambah durasi dari tanggal berakhir saat ini.'
              : 'Perpanjangan setelah kedaluwarsa memulai periode baru setelah pembayaran terverifikasi.'}
          </p>
        </div>

        {pending && (
          <div
            role="status"
            className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-warning/30 bg-warning/5 p-4 text-sm text-text"
          >
            <p>
              Ada pembayaran paket{' '}
              <span className="font-semibold">{pending.plan_name}</span> yang
              belum selesai. Selesaikan pembayaran tersebut sebelum memilih
              paket lain.
            </p>
            <Link
              to={`/pembayaran/${pending.id}`}
              className="inline-flex h-9 shrink-0 items-center justify-center rounded-md border border-border bg-surface px-3 text-sm font-medium text-text transition-colors hover:bg-surface-muted/30"
            >
              Lihat status
            </Link>
          </div>
        )}

        {plans.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="Belum ada paket langganan aktif"
              description="Paket yang tersedia untuk diperpanjang akan tampil di sini."
            />
          </div>
        ) : (
          <ul className="mt-4 grid gap-4 md:grid-cols-2">
            {plans.map((plan) => {
              const planError =
                buyError?.planId === plan.id ? buyError.message : ''
              const busy = buyingId === plan.id
              const disabled = buyingId !== null || Boolean(pending)

              return (
                <li
                  key={plan.id}
                  className="flex flex-col rounded-lg border border-border bg-surface p-5 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="break-words text-base font-semibold text-text">
                      {plan.name}
                    </h3>
                    <Badge tone="info">{plan.duration_days} hari</Badge>
                  </div>
                  <div className="mt-3 flex flex-wrap items-baseline gap-1.5">
                    <p className="text-xl font-semibold tracking-tight text-text">
                      {formatRupiah(plan.price)}
                    </p>
                    <span className="text-sm text-text-muted">
                      / {plan.duration_days} hari
                    </span>
                  </div>
                  <p className="mt-3 flex-1 text-sm leading-relaxed text-text-muted">
                    {plan.description ||
                      `Akses seluruh kursus langganan yang terbit selama ${plan.duration_days} hari.`}
                  </p>
                  <div className="mt-4 border-t border-border pt-4">
                    <Button
                      type="button"
                      className="w-full"
                      loading={busy}
                      disabled={disabled}
                      onClick={() => void handleRenew(plan)}
                    >
                      {busy
                        ? 'Menyiapkan pembayaran...'
                        : activeState
                          ? 'Perpanjang'
                          : current.state === 'expired'
                            ? 'Mulai periode baru'
                            : 'Pilih paket'}
                    </Button>
                    {planError && (
                      <p
                        role="alert"
                        className="mt-3 rounded-md border border-danger/30 bg-danger/5 p-3 text-sm text-danger"
                      >
                        {planError}
                      </p>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="riwayat-langganan-heading">
        <div>
          <h2
            id="riwayat-langganan-heading"
            className="text-lg font-semibold text-text"
          >
            Riwayat langganan
          </h2>
          <p className="mt-1 text-sm text-text-muted">
            Setiap pembelian paket disimpan sebagai periode tersendiri; riwayat
            lama tidak ditimpa.
          </p>
        </div>

        {items.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="Belum ada riwayat langganan"
              description="Pembelian paket langganan yang kamu lakukan akan tampil di sini."
            />
          </div>
        ) : (
          <ul className="mt-4 space-y-3">
            {items.map((item) => {
              const statusInfo = SUB_STATUS[item.status] ?? {
                label: 'Status langganan',
                tone: 'neutral' as Tone,
              }
              const paymentInfo = item.payment
                ? (PAYMENT_STATUS[item.payment.status] ?? {
                    label: 'Status pembayaran',
                    tone: 'neutral' as Tone,
                  })
                : null

              return (
                <li
                  key={item.id}
                  className="rounded-lg border border-border bg-surface p-4 shadow-sm sm:p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs text-text-muted">Paket</p>
                      <h3 className="mt-1 break-words text-base font-semibold text-text">
                        {item.plan.name}
                      </h3>
                    </div>
                    <Badge tone={statusInfo.tone}>{statusInfo.label}</Badge>
                  </div>

                  <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
                    <div className="min-w-0">
                      <dt className="text-xs text-text-muted">Mulai</dt>
                      <dd className="mt-1 break-words text-text">
                        {formatDateTime(item.started_at)}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-xs text-text-muted">Berakhir</dt>
                      <dd className="mt-1 break-words text-text">
                        {formatDateTime(item.expires_at)}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-xs text-text-muted">Dibuat</dt>
                      <dd className="mt-1 break-words text-text">
                        {formatDateTime(item.created_at)}
                      </dd>
                    </div>
                  </dl>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                    {item.payment && paymentInfo ? (
                      <div className="min-w-0">
                        <p className="text-xs text-text-muted">Pembayaran</p>
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          <Badge tone={paymentInfo.tone}>
                            {paymentInfo.label}
                          </Badge>
                          <span className="text-sm font-medium text-text">
                            {formatRupiah(item.payment.amount)}
                          </span>
                          <span className="text-xs text-text-muted">
                            {formatDateTime(item.payment.created_at)}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm text-text-muted">
                        Belum ada transaksi pembayaran.
                      </p>
                    )}

                    {item.status === 'pending' && (
                      <Link
                        to={`/pembayaran/${item.id}`}
                        className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-md border border-border bg-surface px-3 text-sm font-medium text-text transition-colors hover:bg-surface-muted/30"
                      >
                        <ArrowClockwise size={15} aria-hidden="true" />
                        Lihat status pembayaran
                      </Link>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {!activeState && current.state !== 'none' && (
        <div className="flex items-start gap-2 text-xs text-text-muted">
          {current.state === 'expired' ? (
            <WarningCircle
              size={15}
              className="mt-0.5 shrink-0 text-danger"
              aria-hidden="true"
            />
          ) : (
            <CheckCircle
              size={15}
              className="mt-0.5 shrink-0 text-primary-strong"
              aria-hidden="true"
            />
          )}
          <p>
            Status langganan diperbarui setelah pembayaran terverifikasi oleh
            server.
          </p>
        </div>
      )}
    </div>
  )
}
