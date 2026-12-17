import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { supabase } from '../../lib/supabase'
import { formatDate, formatRupiah } from '../../lib/format'
import { statusMeta, type CourseStatus } from '../../lib/course-status'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Spinner } from '../../components/ui/Spinner'

type Course = {
  id: string
  title: string
  description: string | null
  status: CourseStatus
  level: string
  access_type: 'lifetime' | 'subscription'
  price: number | null
  published_at: string | null
  updated_at: string
  categories: { name: string } | null
  profiles: { full_name: string | null } | null
}

type ModerationLog = {
  id: string
  decision: 'approved' | 'rejected' | 'changes_requested'
  notes: string | null
  created_at: string
}

const levels: Record<string, string> = {
  beginner: 'Pemula',
  intermediate: 'Menengah',
  advanced: 'Lanjutan',
}

const decisionMeta: Record<
  ModerationLog['decision'],
  { label: string; tone: 'success' | 'danger' | 'info' }
> = {
  approved: { label: 'Disetujui', tone: 'success' },
  rejected: { label: 'Ditolak', tone: 'danger' },
  changes_requested: { label: 'Minta revisi', tone: 'info' },
}

export default function AdminCourseDetailPage() {
  const { id: courseId } = useParams()

  const [course, setCourse] = useState<Course | null>(null)
  const [logs, setLogs] = useState<ModerationLog[]>([])
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [reason, setReason] = useState('')
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    if (!courseId) return
    let active = true

    const load = async () => {
      setLoading(true)
      setLoadError('')
      const { data: courseData, error: courseError } = await supabase
        .from('courses')
        .select(
          'id, title, description, status, level, access_type, price, published_at, updated_at, categories(name), profiles(full_name)',
        )
        .eq('id', courseId)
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
      setCourse(courseData as unknown as Course)

      const { data: logData, error: logError } = await supabase
        .from('course_moderation_logs')
        .select('id, decision, notes, created_at')
        .eq('course_id', courseId)
        .order('created_at', { ascending: false })

      if (!active) return
      if (logError) {
        setLoadError('Riwayat review gagal dimuat. Coba lagi.')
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
  }, [courseId, refreshKey])

  const deactivate = async () => {
    if (!courseId) return
    setActionError('')
    const trimmed = reason.trim()
    if (!trimmed) {
      setActionError('Alasan wajib diisi.')
      return
    }
    setSaving(true)
    const { error: rpcError } = await supabase.rpc('admin_set_course_inactive', {
      p_course_id: courseId,
      p_reason: trimmed,
    })
    setSaving(false)
    if (rpcError) {
      setActionError(rpcError.message || 'Kursus gagal dinonaktifkan. Coba lagi.')
      return
    }
    setConfirming(false)
    setReason('')
    setNotice('Kursus dinonaktifkan. Guru pemilik telah diberi notifikasi.')
    setRefreshKey((key) => key + 1)
  }

  if (loading) {
    return <Spinner label="Memuat detail kursus…" />
  }

  if (notFound) {
    return (
      <div className="space-y-4">
        <Link
          to="/admin/kursus"
          className="text-sm font-medium text-primary-strong hover:underline"
        >
          ← Kembali ke semua kursus
        </Link>
        <EmptyState
          title="Kursus tidak ditemukan"
          description="Kursus yang kamu cari tidak tersedia."
        />
      </div>
    )
  }

  if (loadError || !course) {
    return (
      <div className="space-y-4">
        <Link
          to="/admin/kursus"
          className="text-sm font-medium text-primary-strong hover:underline"
        >
          ← Kembali ke semua kursus
        </Link>
        <p role="alert" className="text-sm text-danger">
          {loadError || 'Kursus gagal dimuat. Coba lagi.'}
        </p>
        <Button variant="secondary" onClick={() => window.location.reload()}>
          Muat ulang
        </Button>
      </div>
    )
  }

  const canDeactivate = course.status === 'published'

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Link
          to="/admin/kursus"
          className="text-sm font-medium text-primary-strong hover:underline"
        >
          ← Kembali ke semua kursus
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold text-text">{course.title}</h1>
            <p className="mt-1 text-sm text-text-muted">
              {course.profiles?.full_name ?? 'Tanpa nama'} ·{' '}
              {course.categories?.name ?? 'Tanpa kategori'} · diperbarui{' '}
              {formatDate(course.updated_at)}
            </p>
          </div>
          <Badge tone={statusMeta[course.status].tone}>
            {statusMeta[course.status].label}
          </Badge>
        </div>
      </div>

      {notice && (
        <p
          role="status"
          className="rounded-md border border-success/30 bg-success/10 px-4 py-3 text-sm text-success"
        >
          {notice}
        </p>
      )}

      <section className="space-y-3 rounded-lg border border-border bg-surface p-4">
        <h2 className="text-base font-semibold text-text">Informasi kursus</h2>
        {course.description && (
          <p className="whitespace-pre-line text-sm text-text-muted">
            {course.description}
          </p>
        )}
        <dl className="grid gap-3 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-text-muted">Harga</dt>
            <dd className="font-medium text-text">
              {course.access_type === 'lifetime'
                ? formatRupiah(course.price ?? 0)
                : 'Langganan'}
            </dd>
          </div>
          <div>
            <dt className="text-text-muted">Tipe akses</dt>
            <dd className="font-medium text-text">
              {course.access_type === 'lifetime' ? 'Lifetime' : 'Langganan'}
            </dd>
          </div>
          <div>
            <dt className="text-text-muted">Level</dt>
            <dd className="font-medium text-text">
              {levels[course.level] ?? course.level}
            </dd>
          </div>
          <div>
            <dt className="text-text-muted">Terbit</dt>
            <dd className="font-medium text-text">
              {course.published_at ? formatDate(course.published_at) : '—'}
            </dd>
          </div>
        </dl>
      </section>

      <section className="space-y-2 rounded-lg border border-border bg-surface p-4">
        <h2 className="text-base font-semibold text-text">
          Kebijakan akses Siswa
        </h2>
        <p className="text-sm text-text-muted">
          Siswa yang sudah terdaftar (enrollment lama) kehilangan akses ke materi
          kursus setelah kursus dinonaktifkan. Progres dan riwayat belajar tetap
          tersimpan.
        </p>
        <p className="text-sm text-text-muted">
          Untuk kursus lifetime, nonaktifkan hanya karena pelanggaran kebijakan
          atau alasan hukum. Tindakan dan alasan tercatat di audit log, dan Guru
          pemilik menerima notifikasi.
        </p>
      </section>

      {canDeactivate && (
        <section className="space-y-3 rounded-lg border border-border bg-surface p-4">
          <h2 className="text-base font-semibold text-text">Tindakan Admin</h2>
          {actionError && (
            <p role="alert" className="text-sm text-danger">
              {actionError}
            </p>
          )}
          {!confirming ? (
            <Button
              variant="danger"
              size="sm"
              onClick={() => {
                setConfirming(true)
                setActionError('')
              }}
            >
              Nonaktifkan kursus
            </Button>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-text">
                Yakin menonaktifkan kursus ini? Kursus hilang dari katalog dan
                Siswa terdaftar tidak dapat membuka materi.
              </p>
              <label htmlFor="alasan-nonaktif" className="block">
                <span className="mb-1 block text-sm font-medium text-text">
                  Alasan penonaktifan (wajib)
                </span>
                <textarea
                  id="alasan-nonaktif"
                  rows={3}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  className="w-full rounded-md border border-border bg-surface px-3 py-2 text-base text-text outline-none transition-colors focus:border-primary-strong"
                />
              </label>
              <div className="flex gap-2">
                <Button
                  variant="danger"
                  size="sm"
                  disabled={saving}
                  onClick={() => void deactivate()}
                >
                  {saving ? 'Menyimpan…' : 'Ya, nonaktifkan'}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={saving}
                  onClick={() => {
                    setConfirming(false)
                    setReason('')
                    setActionError('')
                  }}
                >
                  Batal
                </Button>
              </div>
            </div>
          )}
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-base font-semibold text-text">
          Riwayat keputusan review
        </h2>
        {logs.length === 0 ? (
          <p className="text-sm text-text-muted">Belum ada keputusan review.</p>
        ) : (
          <ul className="space-y-2">
            {logs.map((log) => (
              <li
                key={log.id}
                className="rounded-lg border border-border bg-surface p-3 text-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge tone={decisionMeta[log.decision].tone}>
                    {decisionMeta[log.decision].label}
                  </Badge>
                  <span className="text-xs text-text-muted">
                    {formatDate(log.created_at)}
                  </span>
                </div>
                {log.notes && (
                  <p className="mt-2 whitespace-pre-line text-text">
                    {log.notes}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
