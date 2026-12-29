import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import {
  CheckCircle,
  Clock,
  CreditCard,
  ShieldCheck,
} from '@phosphor-icons/react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { formatRupiah } from '../../lib/format'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Spinner } from '../../components/ui/Spinner'

type Plan = {
  id: string
  name: string
  description: string | null
  price: number
  duration_days: number
}

export default function PlansPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { session, profile, loading: authLoading } = useAuth()

  const [plans, setPlans] = useState<Plan[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [buyingId, setBuyingId] = useState<string | null>(null)
  const [buyError, setBuyError] = useState<{
    planId: string
    message: string
  } | null>(null)

  useEffect(() => {
    let active = true

    const load = async () => {
      setLoading(true)
      setError('')
      try {
        const { data, error: queryError } = await supabase
          .from('plans')
          .select('id, name, description, price, duration_days')
          .eq('is_active', true)
          .order('price', { ascending: true })

        if (!active) return
        if (queryError) {
          setError('Paket langganan gagal dimuat. Coba lagi.')
          return
        }
        setPlans((data ?? []) as Plan[])
      } catch {
        if (active) setError('Paket langganan gagal dimuat. Coba lagi.')
      } finally {
        if (active) setLoading(false)
      }
    }

    void load()
    return () => {
      active = false
    }
  }, [reloadKey])

  const handleBuy = async (plan: Plan) => {
    if (buyingId) return
    if (!session) {
      navigate('/masuk', {
        state: { from: `${location.pathname}${location.search}` },
      })
      return
    }
    if (profile?.role !== 'student') return

    setBuyError(null)
    setBuyingId(plan.id)
    try {
      const { data, error: invokeError } = await supabase.functions.invoke(
        'create-payment',
        { body: { plan_id: plan.id } },
      )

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

      const redirectUrl = (data as { redirect_url?: string } | null)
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

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:py-10">
      <header className="max-w-3xl">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary-strong">
          Paket langganan
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-text sm:text-3xl">
          Belajar tanpa batas dengan paket langganan
        </h1>
        <p className="mt-3 max-w-[65ch] text-base leading-relaxed text-text-muted">
          Pilih paket aktif untuk membuka akses seluruh kursus langganan yang
          telah terbit sesuai durasi paket. Masa aktif dimulai setelah
          pembayaran terverifikasi.
        </p>
      </header>

      <ul className="mt-6 grid gap-3 rounded-xl border border-border bg-surface p-5 text-sm text-text sm:grid-cols-3">
        <li className="flex items-start gap-2">
          <CheckCircle
            size={18}
            className="mt-0.5 shrink-0 text-primary-strong"
            aria-hidden="true"
          />
          Akses semua kursus langganan yang terbit
        </li>
        <li className="flex items-start gap-2">
          <Clock
            size={18}
            className="mt-0.5 shrink-0 text-primary-strong"
            aria-hidden="true"
          />
          Durasi mengikuti paket yang dipilih
        </li>
        <li className="flex items-start gap-2">
          <ShieldCheck
            size={18}
            className="mt-0.5 shrink-0 text-primary-strong"
            aria-hidden="true"
          />
          Tanpa perpanjangan otomatis; perpanjang manual
        </li>
      </ul>

      <section aria-labelledby="paket-aktif-heading" className="mt-8">
        <h2
          id="paket-aktif-heading"
          className="text-xl font-semibold tracking-tight text-text"
        >
          Pilihan paket aktif
        </h2>

        {loading ? (
          <div className="mt-5 rounded-xl border border-border bg-surface p-6">
            <Spinner label="Memuat paket langganan…" />
          </div>
        ) : error ? (
          <div
            role="alert"
            className="mt-5 rounded-lg border border-danger/30 bg-danger/5 p-5"
          >
            <p className="text-sm text-danger">{error}</p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="mt-3"
              onClick={() => setReloadKey((value) => value + 1)}
            >
              Coba lagi
            </Button>
          </div>
        ) : plans.length === 0 ? (
          <div className="mt-5">
            <EmptyState
              title="Belum ada paket langganan aktif"
              description="Paket yang tersedia untuk pembelian akan tampil di sini."
            />
          </div>
        ) : (
          <ul className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {plans.map((plan) => {
              const planBuyError =
                buyError?.planId === plan.id ? buyError.message : ''
              const nonStudent = profile !== null && profile.role !== 'student'
              const disabled =
                authLoading ||
                buyingId !== null ||
                (session !== null && profile === null) ||
                nonStudent

              return (
                <li
                  key={plan.id}
                  className="flex flex-col rounded-xl border border-border bg-surface p-5 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="break-words text-lg font-semibold text-text">
                      {plan.name}
                    </h3>
                    <Badge tone="info">{plan.duration_days} hari</Badge>
                  </div>

                  <div className="mt-3 flex flex-wrap items-baseline gap-1.5">
                    <p className="text-2xl font-semibold tracking-tight text-text">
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
                      loading={buyingId === plan.id}
                      disabled={disabled}
                      onClick={() => void handleBuy(plan)}
                    >
                      {buyingId === plan.id
                        ? 'Menyiapkan pembayaran…'
                        : 'Beli paket'}
                    </Button>
                    <p className="mt-3 text-center text-xs leading-relaxed text-text-muted">
                      Dengan membeli paket, kamu menyetujui{' '}
                      <Link
                        to="/ketentuan-penggunaan"
                        className="font-medium text-primary-strong underline-offset-4 hover:underline"
                      >
                        Ketentuan Penggunaan
                      </Link>
                      .
                    </p>

                    {!session && !authLoading && (
                      <p className="mt-2 text-center text-xs text-text-muted">
                        Kamu akan diarahkan ke halaman masuk.
                      </p>
                    )}
                    {nonStudent && (
                      <p className="mt-2 text-center text-xs text-text-muted">
                        Pembelian paket hanya untuk akun siswa.
                      </p>
                    )}
                    {planBuyError && (
                      <p
                        role="alert"
                        className="mt-3 rounded-md border border-danger/30 bg-danger/5 p-3 text-sm text-danger"
                      >
                        {planBuyError}
                      </p>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}

        <p className="mt-5 flex items-start gap-2 text-xs leading-relaxed text-text-muted">
          <CreditCard
            size={15}
            className="mt-0.5 shrink-0"
            aria-hidden="true"
          />
          Pembayaran diproses melalui Midtrans Sandbox. Status langganan dan
          instruksi pembayaran ditampilkan setelah transaksi dibuat.
        </p>
      </section>
    </div>
  )
}
