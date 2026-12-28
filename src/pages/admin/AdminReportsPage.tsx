import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { formatDate, formatRupiah } from '../../lib/format'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Spinner } from '../../components/ui/Spinner'

type ReportSummary = {
  range: { from: string; to: string }
  revenue: {
    orders_paid_count: number
    orders_paid_amount: number
    subscriptions_paid_count: number
    subscriptions_paid_amount: number
    gross_amount: number
    refunds_count: number
    refunds_amount: number
    refunds_pending_count: number
    refunds_pending_amount: number
    refunds_completed_count: number
    refunds_completed_amount: number
    estimated_net_amount: number
  }
  activity: {
    new_users: number
    new_enrollments: number
    revoked_enrollments: number
    active_users: number
    lessons_completed: number
    quiz_attempts: number
    reviews_created: number
    certificates_issued: number
  }
}

function todayLocalDate(): string {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function monthStartDate(today: string): string {
  return `${today.slice(0, 8)}01`
}

function formatDateLabel(value: string): string {
  const [year, month, day] = value.split('-').map(Number)
  if (!year || !month || !day) return value
  return formatDate(new Date(year, month - 1, day))
}

const TODAY = todayLocalDate()
const DEFAULT_FROM = monthStartDate(TODAY)

function StatCard({
  label,
  value,
  hint,
}: {
  label: string
  value: string | number
  hint?: string
}) {
  return (
    <div className="min-w-0 rounded-lg border border-border bg-surface p-4">
      <dt className="text-sm text-text-muted">{label}</dt>
      <dd className="mt-1 break-words text-xl font-semibold text-text sm:text-2xl">
        {value}
      </dd>
      {hint && <dd className="mt-1 text-xs text-text-muted">{hint}</dd>}
    </div>
  )
}

export default function AdminReportsPage() {
  const [fromInput, setFromInput] = useState(DEFAULT_FROM)
  const [toInput, setToInput] = useState(TODAY)
  const [range, setRange] = useState({ from: DEFAULT_FROM, to: TODAY })
  const [filterError, setFilterError] = useState('')

  const [summary, setSummary] = useState<ReportSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let active = true

    const load = async () => {
      setLoading(true)
      setLoadError('')
      try {
        const { data, error } = await supabase.rpc('admin_reports_summary', {
          p_from: range.from,
          p_to: range.to,
        })
        if (!active) return
        if (error) {
          setLoadError('Laporan gagal dimuat. Coba lagi.')
          return
        }
        const payload = data as ReportSummary | null
        if (!payload?.revenue || !payload?.activity) {
          setLoadError('Laporan gagal dimuat. Coba lagi.')
          return
        }
        setSummary(payload)
      } catch {
        if (active) setLoadError('Laporan gagal dimuat. Coba lagi.')
      } finally {
        if (active) setLoading(false)
      }
    }

    void load()
    return () => {
      active = false
    }
  }, [range, reloadKey])

  const applyFilter = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const from = fromInput.trim()
    const to = toInput.trim()
    if (!from || !to) {
      setFilterError('Tanggal mulai dan selesai wajib diisi.')
      return
    }
    if (from > to) {
      setFilterError('Tanggal mulai tidak boleh melebihi tanggal selesai.')
      return
    }
    setFilterError('')
    if (from === range.from && to === range.to) {
      setReloadKey((value) => value + 1)
      return
    }
    setRange({ from, to })
  }

  const resetFilter = () => {
    setFilterError('')
    setFromInput(DEFAULT_FROM)
    setToInput(TODAY)
    if (range.from === DEFAULT_FROM && range.to === TODAY) {
      setReloadKey((value) => value + 1)
      return
    }
    setRange({ from: DEFAULT_FROM, to: TODAY })
  }

  const revenue = summary?.revenue
  const activity = summary?.activity

  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <div>
          <h1 className="text-2xl font-semibold text-text">Laporan</h1>
          <p className="mt-1 text-sm text-text-muted">
            Ringkasan estimasi pendapatan dan aktivitas dasar platform.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="warning">Data sandbox</Badge>
          <Badge tone="info">Estimasi</Badge>
          <span className="text-xs text-text-muted">
            Bukan pendapatan nyata dan belum dipotong biaya gateway.
          </span>
        </div>
      </div>

      <form
        className="space-y-4 rounded-lg border border-border bg-surface p-4"
        onSubmit={applyFilter}
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:max-w-xl">
          <label htmlFor="laporan-dari" className="block">
            <span className="mb-1 block text-sm font-medium text-text">
              Tanggal mulai
            </span>
            <input
              id="laporan-dari"
              type="date"
              required
              value={fromInput}
              onChange={(event) => setFromInput(event.target.value)}
              className="h-11 w-full rounded-md border border-border bg-surface px-3 text-base text-text outline-none transition-colors focus:border-primary-strong"
            />
          </label>
          <label htmlFor="laporan-sampai" className="block">
            <span className="mb-1 block text-sm font-medium text-text">
              Tanggal selesai
            </span>
            <input
              id="laporan-sampai"
              type="date"
              required
              value={toInput}
              onChange={(event) => setToInput(event.target.value)}
              className="h-11 w-full rounded-md border border-border bg-surface px-3 text-base text-text outline-none transition-colors focus:border-primary-strong"
            />
          </label>
        </div>

        {filterError && (
          <p role="alert" className="text-sm text-danger">
            {filterError}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <Button type="submit" loading={loading}>
            Terapkan filter
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={loading}
            onClick={resetFilter}
          >
            Bulan ini
          </Button>
        </div>

        <p className="text-xs text-text-muted">
          Periode aktif: {formatDateLabel(range.from)} –{' '}
          {formatDateLabel(range.to)} (WIB)
        </p>
      </form>

      {loading ? (
        <Spinner label="Memuat laporan…" />
      ) : loadError ? (
        <div className="space-y-3">
          <p role="alert" className="text-sm text-danger">
            {loadError}
          </p>
          <Button
            variant="secondary"
            onClick={() => setReloadKey((value) => value + 1)}
          >
            Coba lagi
          </Button>
        </div>
      ) : summary && revenue && activity ? (
        <>
          <section aria-labelledby="pendapatan-laporan" className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2
                id="pendapatan-laporan"
                className="text-lg font-semibold text-text"
              >
                Estimasi pendapatan
              </h2>
              <span className="text-xs text-text-muted">
                {formatDateLabel(summary.range.from)} –{' '}
                {formatDateLabel(summary.range.to)} WIB
              </span>
            </div>

            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                label="Order lunas"
                value={formatRupiah(revenue.orders_paid_amount)}
                hint={`${revenue.orders_paid_count} order pada periode`}
              />
              <StatCard
                label="Langganan lunas"
                value={formatRupiah(revenue.subscriptions_paid_amount)}
                hint={`${revenue.subscriptions_paid_count} pembayaran langganan`}
              />
              <StatCard
                label="Refund tercatat"
                value={formatRupiah(revenue.refunds_amount)}
                hint={`${revenue.refunds_count} refund: ${revenue.refunds_completed_count} selesai, ${revenue.refunds_pending_count} menunggu`}
              />
              <StatCard
                label="Estimasi bersih"
                value={formatRupiah(revenue.estimated_net_amount)}
                hint="Setelah refund tercatat; belum termasuk biaya gateway"
              />
            </dl>

            <div className="space-y-1 rounded-lg border border-border bg-surface p-4 text-sm text-text-muted">
              <p>
                Refund selesai:{' '}
                <span className="font-medium text-text">
                  {formatRupiah(revenue.refunds_completed_amount)}
                </span>{' '}
                ({revenue.refunds_completed_count} refund) · Refund menunggu:{' '}
                <span className="font-medium text-text">
                  {formatRupiah(revenue.refunds_pending_amount)}
                </span>{' '}
                ({revenue.refunds_pending_count} refund)
              </p>
              <p>
                Total pendapatan kotor:{' '}
                <span className="font-medium text-text">
                  {formatRupiah(revenue.gross_amount)}
                </span>
                . Estimasi bersih = order lunas + langganan lunas − seluruh
                refund tercatat pada periode.
              </p>
              <p>
                Order dan langganan dihitung berdasarkan waktu pembayaran pada
                periode, termasuk yang kemudian direfund. Refund dihitung
                berdasarkan tanggal refund.
              </p>
            </div>
          </section>

          <section aria-labelledby="aktivitas-laporan" className="space-y-3">
            <h2
              id="aktivitas-laporan"
              className="text-lg font-semibold text-text"
            >
              Aktivitas dasar
            </h2>

            <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard
                label="Enrollment baru"
                value={activity.new_enrollments}
              />
              <StatCard
                label="Pengguna aktif"
                value={activity.active_users}
                hint="Enrollment, progres, atau kuis"
              />
              <StatCard
                label="Pelajaran selesai"
                value={activity.lessons_completed}
              />
              <StatCard
                label="Percobaan kuis"
                value={activity.quiz_attempts}
              />
              <StatCard label="Ulasan baru" value={activity.reviews_created} />
              <StatCard
                label="Sertifikat terbit"
                value={activity.certificates_issued}
              />
              <StatCard label="Akun baru" value={activity.new_users} />
              <StatCard
                label="Akses dicabut"
                value={activity.revoked_enrollments}
              />
            </dl>

            <p className="text-xs text-text-muted">
              Pengguna aktif adalah pengguna dengan enrollment baru, pembaruan
              progres pelajaran, atau percobaan kuis pada periode. Seluruh
              angka adalah agregat tanpa data pribadi. Periode mengikuti
              tanggal kalender Asia/Jakarta (WIB).
            </p>
          </section>
        </>
      ) : null}
    </div>
  )
}
