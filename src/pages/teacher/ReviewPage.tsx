import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Spinner } from '../../components/ui/Spinner'
import { formatDate } from '../../lib/format'
import { statusMeta, type CourseStatus } from '../../lib/course-status'

type Course = {
  id: string
  title: string
  status: CourseStatus
  published_at: string | null
}

type ModerationLog = {
  id: string
  decision: 'approved' | 'rejected' | 'changes_requested'
  notes: string | null
  created_at: string
}

const SUBMITTABLE: CourseStatus[] = ['draft', 'changes_requested', 'rejected']

const decisionMeta: Record<
  ModerationLog['decision'],
  { label: string; tone: 'success' | 'danger' | 'info' }
> = {
  approved: { label: 'Disetujui', tone: 'success' },
  rejected: { label: 'Ditolak', tone: 'danger' },
  changes_requested: { label: 'Minta revisi', tone: 'info' },
}

const statusDescription: Record<CourseStatus, string> = {
  draft: 'Kursus masih draf. Lengkapi materi lalu ajukan untuk review.',
  pending_review: 'Sedang ditinjau Admin. Kamu tetap bisa memperbaiki materi tanpa mengubah status.',
  changes_requested: 'Admin meminta revisi. Perbaiki sesuai catatan lalu ajukan ulang.',
  rejected: 'Kursus ditolak. Perbaiki sesuai catatan lalu ajukan ulang.',
  published: 'Kursus terbit dan tampil di katalog. Perubahan struktur langsung berlaku tanpa review ulang.',
  inactive: 'Kursus dinonaktifkan Admin dan tidak tampil di katalog.',
}

export default function ReviewPage() {
  const { profile } = useAuth()
  const { id: courseId } = useParams()

  const [course, setCourse] = useState<Course | null>(null)
  const [logs, setLogs] = useState<ModerationLog[]>([])
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    if (!profile || !courseId) return
    let active = true

    const load = async () => {
      const { data: courseData, error: courseError } = await supabase
        .from('courses')
        .select('id, title, status, published_at')
        .eq('id', courseId)
        .eq('teacher_id', profile.id)
        .maybeSingle()

      if (!active) return
      if (courseError) {
        setLoadError('Kursus gagal dimuat. Coba lagi.')
        setLoading(false)
        return
      }
      if (!courseData) {
        setNotFound(true)
        setLoading(false)
        return
      }
      setCourse(courseData as Course)

      const { data: logData, error: logError } = await supabase
        .from('course_moderation_logs')
        .select('id, decision, notes, created_at')
        .eq('course_id', courseId)
        .order('created_at', { ascending: false })

      if (!active) return
      if (logError) {
        setLoadError('Catatan review gagal dimuat. Coba lagi.')
        setLoading(false)
        return
      }
      setLogs((logData ?? []) as ModerationLog[])
      setLoading(false)
    }

    void load()
    return () => {
      active = false
    }
  }, [profile, courseId, refreshKey])

  const submitReview = async () => {
    if (!course || saving) return
    setSaving(true)
    setError('')
    setNotice('')
    const { error: rpcError } = await supabase.rpc('submit_course_for_review', {
      p_course_id: course.id,
    })
    setSaving(false)
    if (rpcError) {
      setError(rpcError.message || 'Pengajuan gagal. Coba lagi.')
      return
    }
    setNotice('Kursus diajukan untuk review.')
    setRefreshKey((key) => key + 1)
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-semibold text-text">Status review</h1>
        <Spinner label="Memuat status review…" />
      </div>
    )
  }

  if (notFound) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-semibold text-text">Status review</h1>
        <EmptyState
          title="Kursus tidak ditemukan"
          description="Kursus ini tidak ada atau bukan milikmu."
          action={
            <Link
              to="/guru/kursus"
              className="font-medium text-primary-strong hover:underline"
            >
              Kembali ke daftar kursus
            </Link>
          }
        />
      </div>
    )
  }

  if (loadError || !course) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-semibold text-text">Status review</h1>
        <p role="alert" className="text-sm text-danger">
          {loadError || 'Kursus gagal dimuat. Coba lagi.'}
        </p>
      </div>
    )
  }

  const meta = statusMeta[course.status]
  const canSubmit = SUBMITTABLE.includes(course.status)
  const latest = logs[0] ?? null

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold text-text">Status review</h1>
          <p className="mt-1 text-sm text-text-muted">{course.title}</p>
        </div>
        <div className="flex flex-wrap gap-3 text-sm">
          <Link
            to="/guru/kursus"
            className="font-medium text-primary-strong hover:underline"
          >
            Daftar kursus
          </Link>
          <Link
            to={`/guru/kursus/${course.id}/edit`}
            className="font-medium text-primary-strong hover:underline"
          >
            Edit detail kursus
          </Link>
          <Link
            to={`/guru/kursus/${course.id}/kurikulum`}
            className="font-medium text-primary-strong hover:underline"
          >
            Kurikulum
          </Link>
          <Link
            to={`/guru/kursus/${course.id}/kuis`}
            className="font-medium text-primary-strong hover:underline"
          >
            Kuis
          </Link>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm text-success">
          {notice}
        </p>
      )}

      <section className="space-y-3 rounded-lg border border-border bg-surface p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={meta.tone}>{meta.label}</Badge>
          {course.published_at && (
            <span className="text-sm text-text-muted">
              Terbit sejak {formatDate(course.published_at)}
            </span>
          )}
        </div>
        <p className="text-sm text-text-muted">{statusDescription[course.status]}</p>
        {canSubmit && (
          <Button onClick={() => void submitReview()} loading={saving}>
            Ajukan review
          </Button>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="font-medium text-text">Catatan review</h2>
        {latest ? (
          <div className="rounded-lg border border-border bg-surface-muted/20 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={decisionMeta[latest.decision].tone}>
                {decisionMeta[latest.decision].label}
              </Badge>
              <span className="text-sm text-text-muted">
                {formatDate(latest.created_at)}
              </span>
            </div>
            <p className="mt-2 text-sm text-text">
              {latest.notes || 'Admin tidak menuliskan catatan.'}
            </p>
          </div>
        ) : (
          <p className="text-sm text-text-muted">
            Belum ada catatan review dari Admin.
          </p>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="font-medium text-text">Riwayat keputusan</h2>
        {logs.length === 0 ? (
          <p className="text-sm text-text-muted">
            Belum ada riwayat keputusan.
          </p>
        ) : (
          <ol className="space-y-2">
            {logs.map((log) => (
              <li
                key={log.id}
                className="rounded-md border border-border bg-surface p-3"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={decisionMeta[log.decision].tone}>
                    {decisionMeta[log.decision].label}
                  </Badge>
                  <span className="text-sm text-text-muted">
                    {formatDate(log.created_at)}
                  </span>
                </div>
                <p className="mt-1 text-sm text-text">
                  {log.notes || 'Tanpa catatan.'}
                </p>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  )
}
