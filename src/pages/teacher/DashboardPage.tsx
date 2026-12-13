import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { formatDate, formatRupiah } from '../../lib/format'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Spinner } from '../../components/ui/Spinner'
import type { TeacherDashboardSummary } from '../../types/database'

type CourseStatus =
  | 'draft'
  | 'pending_review'
  | 'changes_requested'
  | 'published'
  | 'rejected'
  | 'inactive'

type TeacherCourse = {
  id: string
  title: string
  status: CourseStatus
  access_type: 'lifetime' | 'subscription'
  price: number | null
  updated_at: string
}

type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info'

const statusMeta: Record<CourseStatus, { label: string; tone: Tone }> = {
  draft: { label: 'Draf', tone: 'neutral' },
  pending_review: { label: 'Menunggu review', tone: 'warning' },
  changes_requested: { label: 'Perlu revisi', tone: 'info' },
  published: { label: 'Terbit', tone: 'success' },
  rejected: { label: 'Ditolak', tone: 'danger' },
  inactive: { label: 'Nonaktif', tone: 'neutral' },
}

const summaryStatusKeys: { key: keyof TeacherDashboardSummary; status: CourseStatus }[] = [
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

export default function TeacherDashboardPage() {
  const { profile } = useAuth()
  const [summary, setSummary] = useState<TeacherDashboardSummary | null>(null)
  const [courses, setCourses] = useState<TeacherCourse[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!profile) return
    let active = true

    const load = async () => {
      setLoading(true)
      setError('')
      const [summaryResult, coursesResult] = await Promise.all([
        supabase.rpc('teacher_dashboard_summary').single(),
        supabase
          .from('courses')
          .select('id, title, status, access_type, price, updated_at')
          .eq('teacher_id', profile.id)
          .order('updated_at', { ascending: false })
          .limit(5),
      ])

      if (!active) return
      if (summaryResult.error || coursesResult.error) {
        setError('Data ringkasan gagal dimuat. Coba lagi.')
        setLoading(false)
        return
      }

      setSummary(summaryResult.data as TeacherDashboardSummary)
      setCourses((coursesResult.data ?? []) as TeacherCourse[])
      setLoading(false)
    }

    void load()
    return () => {
      active = false
    }
  }, [profile])

  if (loading) {
    return <Spinner label="Memuat ringkasan…" />
  }

  if (error || !summary) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold text-text">Ringkasan Guru</h1>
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-text">Ringkasan Guru</h1>
          <p className="mt-1 text-sm text-text-muted">
            Selamat datang, {profile?.full_name ?? 'Guru'}. Ini ringkasan kursus milikmu.
          </p>
        </div>
        <Link
          to="/guru/kursus/baru"
          className="inline-flex h-11 items-center justify-center rounded-md bg-primary-strong px-4 text-base font-medium text-white hover:bg-primary"
        >
          Buat kursus
        </Link>
      </div>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total kursus" value={summary.total_courses} />
        <StatCard label="Kursus terbit" value={summary.published_courses} />
        <StatCard label="Menunggu review" value={summary.pending_review} />
        <StatCard label="Total peserta" value={summary.total_students} />
      </dl>

      <section className="rounded-lg border border-border bg-surface p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-medium text-text">Estimasi pendapatan</h2>
          <span className="text-xs text-text-muted">dari pesanan lunas</span>
        </div>
        <p className="mt-1 text-2xl font-semibold text-text">
          {formatRupiah(summary.estimated_revenue)}
        </p>
        <p className="mt-1 text-xs text-text-muted">
          Angka agregat saja; tanpa data pribadi Siswa.
        </p>
      </section>

      <section aria-labelledby="status-kursus" className="space-y-3">
        <h2 id="status-kursus" className="text-sm font-medium text-text">
          Jumlah kursus per status
        </h2>
        <ul className="flex flex-wrap gap-2">
          {summaryStatusKeys.map(({ key, status }) => (
            <li key={status}>
              <Badge tone={statusMeta[status].tone}>
                {statusMeta[status].label}: {summary[key]}
              </Badge>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="kursus-terbaru" className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 id="kursus-terbaru" className="text-sm font-medium text-text">
            Kursus terbaru
          </h2>
          <Link
            to="/guru/kursus"
            className="text-sm font-medium text-primary-strong hover:underline"
          >
            Lihat semua
          </Link>
        </div>

        {courses.length === 0 ? (
          <EmptyState
            title="Belum ada kursus"
            description="Kursus yang kamu buat akan muncul di sini beserta statusnya."
          />
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
            {courses.map((course) => (
              <li
                key={course.id}
                className="flex flex-wrap items-center justify-between gap-3 p-4"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-text">{course.title}</p>
                  <p className="mt-0.5 text-xs text-text-muted">
                    {course.access_type === 'lifetime'
                      ? formatRupiah(course.price ?? 0)
                      : 'Langganan'}{' '}
                    · diperbarui {formatDate(course.updated_at)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <Badge tone={statusMeta[course.status].tone}>
                    {statusMeta[course.status].label}
                  </Badge>
                  <Link
                    to={`/guru/kursus/${course.id}/edit`}
                    className="text-sm font-medium text-primary-strong hover:underline"
                  >
                    Kelola
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
