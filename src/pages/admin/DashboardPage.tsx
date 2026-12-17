import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Spinner } from '../../components/ui/Spinner'
import { statusMeta, type CourseStatus } from '../../lib/course-status'
import { NotificationBell } from '../../components/NotificationBell'

type AdminSummary = {
  users_total: number
  students_total: number
  teachers_total: number
  courses_total: number
  draft_courses: number
  pending_review: number
  changes_requested: number
  published_courses: number
  rejected_courses: number
  inactive_courses: number
  orders_total: number
  orders_pending: number
  orders_paid: number
  orders_failed: number
  orders_expired: number
}

const statusKeys: { key: keyof AdminSummary; status: CourseStatus }[] = [
  { key: 'draft_courses', status: 'draft' },
  { key: 'pending_review', status: 'pending_review' },
  { key: 'changes_requested', status: 'changes_requested' },
  { key: 'published_courses', status: 'published' },
  { key: 'rejected_courses', status: 'rejected' },
  { key: 'inactive_courses', status: 'inactive' },
]

function StatCard({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border border-border bg-surface p-4">
      <dt className="text-sm text-text-muted">{label}</dt>
      <dd className="mt-1 text-2xl font-semibold text-text">{value}</dd>
    </div>
  )
}

export default function AdminDashboardPage() {
  const { profile } = useAuth()
  const [summary, setSummary] = useState<AdminSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!profile) return
    let active = true

    const load = async () => {
      setLoading(true)
      setError('')
      const summaryResult = await supabase
        .rpc('admin_dashboard_summary')
        .single()

      if (!active) return
      if (summaryResult.error) {
        setError('Data ringkasan gagal dimuat. Coba lagi.')
        setLoading(false)
        return
      }
      setSummary(summaryResult.data as AdminSummary)
      setLoading(false)
    }

    void load()
    return () => {
      active = false
    }
  }, [profile])

  if (!profile) return null

  if (loading) {
    return <Spinner label="Memuat ringkasan admin…" />
  }

  if (error || !summary) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold text-text">Ringkasan Admin</h1>
        <p role="alert" className="text-sm text-danger">
          {error || 'Data ringkasan tidak tersedia.'}
        </p>
        <Button variant="secondary" onClick={() => window.location.reload()}>
          Muat ulang
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold text-text">Ringkasan Admin</h1>
          <p className="mt-1 text-sm text-text-muted">
            Pantau pengguna, kursus, dan transaksi platform.
          </p>
        </div>
        <NotificationBell
          userId={profile.id}
          linkFor={(item) =>
            item.course_id ? `/admin/review/${item.course_id}` : '/admin/kursus'
          }
        />
      </div>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total pengguna" value={summary.users_total} />
        <StatCard label="Guru" value={summary.teachers_total} />
        <StatCard label="Siswa" value={summary.students_total} />
        <StatCard label="Total kursus" value={summary.courses_total} />
        <StatCard label="Menunggu review" value={summary.pending_review} />
        <StatCard label="Kursus terbit" value={summary.published_courses} />
        <StatCard label="Transaksi" value={summary.orders_total} />
        <StatCard label="Transaksi bermasalah" value={summary.orders_failed} />
      </dl>

      <section
        aria-labelledby="status-kursus-admin"
        className="space-y-3"
      >
        <h2 id="status-kursus-admin" className="text-sm font-medium text-text">
          Jumlah kursus per status
        </h2>
        <ul className="flex flex-wrap gap-2">
          {statusKeys.map(({ key, status }) => (
            <li key={status}>
              <Badge tone={statusMeta[status].tone}>
                {statusMeta[status].label}: {summary[key]}
              </Badge>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="aksi-cepat" className="space-y-3">
        <h2 id="aksi-cepat" className="text-sm font-medium text-text">
          Aksi cepat
        </h2>
        <div className="flex flex-wrap gap-3">
          <Link
            to="/admin/review"
            className="rounded-md border border-border bg-surface px-4 py-3 text-sm font-medium text-primary-strong hover:bg-surface-muted/20"
          >
            Antrean review kursus
          </Link>
          <Link
            to="/admin/pendapatan"
            className="rounded-md border border-border bg-surface px-4 py-3 text-sm font-medium text-primary-strong hover:bg-surface-muted/20"
          >
            Transaksi & pendapatan
          </Link>
        </div>
      </section>

      <section aria-labelledby="transaksi" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="transaksi" className="text-sm font-medium text-text">
            Transaksi
          </h2>
          <span className="text-xs text-text-muted">
            Data pembayaran berasal dari sandbox.
          </span>
        </div>
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="Menunggu bayar" value={summary.orders_pending} />
          <StatCard label="Lunas" value={summary.orders_paid} />
          <StatCard label="Gagal" value={summary.orders_failed} />
          <StatCard label="Kedaluwarsa" value={summary.orders_expired} />
        </dl>
      </section>
    </div>
  )
}
