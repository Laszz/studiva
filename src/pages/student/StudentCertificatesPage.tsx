import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import {
  ArrowClockwise,
  ArrowRight,
  CheckCircle,
} from '@phosphor-icons/react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Spinner } from '../../components/ui/Spinner'

type CertificateItem = {
  id: string
  certificate_number: string
  issued_at: string
  course_id: string
  course_title: string
  course_slug: string
  teacher_name: string
}

type CourseItem = {
  course_id: string
  title: string
  slug: string
  teacher_name: string
  progress_percent: number
  lessons_total: number
  lessons_completed: number
  quizzes_total: number
  quizzes_passed: number
  eligible: boolean
  has_certificate: boolean
}

type CertificateOverview = {
  certificates: CertificateItem[]
  courses: CourseItem[]
}

type CertificateResult = {
  certificate_id: string
  certificate_number: string
  issued_at?: string
  url: string
  expires_in: number
}

type ActionBusy = { kind: 'issue' | 'download'; id: string } | null
type ActionError = { key: string; message: string } | null
type IssueNotice = {
  url: string
  certificateNumber: string
  message: string
} | null

const MONTHS_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
]

function formatDateWib(value: string): string {
  const date = new Date(value)
  const wib = new Date(date.getTime() + 7 * 60 * 60 * 1000)
  return `${wib.getUTCDate()} ${
    MONTHS_ID[wib.getUTCMonth()]
  } ${wib.getUTCFullYear()}`
}

async function invokeErrorMessage(
  error: unknown,
  fallback: string,
): Promise<{ status?: number; message: string }> {
  const context = (error as { context?: Response } | null)?.context
  if (!context) return { message: fallback }
  let message = fallback
  try {
    const parsed = (await context.clone().json()) as { message?: unknown }
    if (typeof parsed?.message === 'string' && parsed.message.trim()) {
      message = parsed.message
    }
  } catch {
    // gunakan pesan umum
  }
  return { status: context.status, message }
}

export default function StudentCertificatesPage() {
  const { profile, loading: authLoading } = useAuth()
  const userId = profile?.id
  const navigate = useNavigate()
  const location = useLocation()

  const [data, setData] = useState<CertificateOverview | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [busy, setBusy] = useState<ActionBusy>(null)
  const [actionError, setActionError] = useState<ActionError>(null)
  const [notice, setNotice] = useState<IssueNotice>(null)

  useEffect(() => {
    if (!userId) return
    let active = true

    const load = async () => {
      setLoading(true)
      setError('')
      try {
        const { data: result, error: rpcError } = await supabase.rpc(
          'student_certificate_overview',
        )
        if (!active) return
        if (rpcError || !result) {
          setError('Sertifikat gagal dimuat. Coba lagi.')
          return
        }
        setData(result as CertificateOverview)
      } catch {
        if (active) setError('Sertifikat gagal dimuat. Coba lagi.')
      } finally {
        if (active) setLoading(false)
      }
    }

    void load()
    return () => {
      active = false
    }
  }, [userId, reloadKey])

  const handleIssue = async (course: CourseItem) => {
    if (busy) return
    setActionError(null)
    setNotice(null)
    setBusy({ kind: 'issue', id: course.course_id })
    try {
      const { data: invoked, error: invokeError } =
        await supabase.functions.invoke('issue-certificate', {
          body: { action: 'issue', course_id: course.course_id },
        })

      if (invokeError) {
        const detail = await invokeErrorMessage(
          invokeError,
          'Gagal menerbitkan sertifikat. Coba lagi.',
        )
        if (detail.status === 401) {
          navigate('/masuk', {
            state: { from: `${location.pathname}${location.search}` },
          })
          return
        }
        setActionError({
          key: `issue:${course.course_id}`,
          message: detail.message,
        })
        return
      }

      const result = invoked as Partial<CertificateResult> | null
      if (!result?.url || !result.certificate_number) {
        setActionError({
          key: `issue:${course.course_id}`,
          message: 'Gagal menerbitkan sertifikat. Coba lagi.',
        })
        return
      }

      setNotice({
        url: result.url,
        certificateNumber: result.certificate_number,
        message: 'Sertifikat berhasil diterbitkan. PDF siap diunduh.',
      })
      setReloadKey((value) => value + 1)
    } catch {
      setActionError({
        key: `issue:${course.course_id}`,
        message: 'Tidak dapat terhubung ke server. Coba lagi.',
      })
    } finally {
      setBusy(null)
    }
  }

  const handleDownload = async (certificate: CertificateItem) => {
    if (busy) return
    setActionError(null)
    setNotice(null)
    setBusy({ kind: 'download', id: certificate.id })
    try {
      const { data: invoked, error: invokeError } =
        await supabase.functions.invoke('issue-certificate', {
          body: { action: 'download', certificate_id: certificate.id },
        })

      if (invokeError) {
        const detail = await invokeErrorMessage(
          invokeError,
          'Gagal menyiapkan unduhan sertifikat. Coba lagi.',
        )
        if (detail.status === 401) {
          navigate('/masuk', {
            state: { from: `${location.pathname}${location.search}` },
          })
          return
        }
        setActionError({
          key: `download:${certificate.id}`,
          message: detail.message,
        })
        return
      }

      const result = invoked as Partial<CertificateResult> | null
      if (!result?.url) {
        setActionError({
          key: `download:${certificate.id}`,
          message: 'Gagal menyiapkan unduhan sertifikat. Coba lagi.',
        })
        return
      }

      setNotice({
        url: result.url,
        certificateNumber:
          result.certificate_number ?? certificate.certificate_number,
        message: 'Tautan unduhan siap digunakan.',
      })
    } catch {
      setActionError({
        key: `download:${certificate.id}`,
        message: 'Tidak dapat terhubung ke server. Coba lagi.',
      })
    } finally {
      setBusy(null)
    }
  }

  if (authLoading || (!userId && loading)) {
    return (
      <div className="mx-auto w-full max-w-5xl">
        <Spinner label="Memuat sertifikat..." />
      </div>
    )
  }

  if (error) {
    return (
      <div className="mx-auto w-full max-w-5xl">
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
            <ArrowClockwise size={15} aria-hidden="true" /> Coba lagi
          </Button>
        </div>
      </div>
    )
  }

  if (loading || !data) {
    return (
      <div className="mx-auto w-full max-w-5xl">
        <Spinner label="Memuat sertifikat..." />
      </div>
    )
  }

  const certificates = data.certificates ?? []
  const courses = data.courses ?? []
  const eligibleCourses = courses.filter(
    (course) => course.eligible && !course.has_certificate,
  )
  const inProgressCourses = courses.filter(
    (course) => !course.eligible && !course.has_certificate,
  )

  return (
    <div className="mx-auto w-full max-w-5xl space-y-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-text">
          Sertifikat
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-text-muted">
          Sertifikat digital diterbitkan setelah seluruh pelajaran wajib
          selesai dan seluruh kuis modul lulus. Setiap kursus memiliki satu
          sertifikat yang dapat diunduh sebagai PDF.
        </p>
      </header>

      {notice && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-success/30 bg-success/5 p-4"
        >
          <div className="flex min-w-0 items-start gap-2.5">
            <CheckCircle
              size={20}
              className="mt-0.5 shrink-0 text-success"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-sm font-medium text-text">{notice.message}</p>
              <p className="mt-0.5 break-all text-xs text-text-muted">
                {notice.certificateNumber}
              </p>
            </div>
          </div>
          <a
            href={notice.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 shrink-0 items-center justify-center rounded-md bg-primary-strong px-3 text-sm font-medium text-white transition-colors hover:bg-primary"
          >
            Unduh sertifikat
          </a>
        </div>
      )}

      {certificates.length === 0 &&
        eligibleCourses.length === 0 &&
        inProgressCourses.length === 0 && (
          <EmptyState
            title="Belum ada sertifikat"
            description="Sertifikat akan tersedia setelah kamu menyelesaikan seluruh pelajaran wajib dan kuis modul pada kursus yang dapat diakses."
            action={
              <Link
                to="/siswa/kursus"
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-md bg-primary-strong px-4 text-sm font-medium text-white transition-colors hover:bg-primary"
              >
                Lihat kursus saya
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            }
          />
        )}

      {(certificates.length > 0 ||
        eligibleCourses.length > 0 ||
        inProgressCourses.length > 0) && (
        <>
          <section aria-labelledby="sertifikat-saya-heading">
            <div>
              <h2
                id="sertifikat-saya-heading"
                className="text-lg font-semibold text-text"
              >
                Sertifikat saya
              </h2>
              <p className="mt-1 text-sm text-text-muted">
                Sertifikat yang sudah terbit hanya dapat diubah oleh Admin
                melalui proses koreksi.
              </p>
            </div>

            {certificates.length === 0 ? (
              <div className="mt-4">
                <EmptyState
                  title="Belum ada sertifikat terbit"
                  description="Sertifikat yang memenuhi syarat akan tampil di sini."
                />
              </div>
            ) : (
              <ul className="mt-4 grid gap-4 lg:grid-cols-2">
                {certificates.map((certificate) => {
                  const key = `download:${certificate.id}`
                  const isBusy =
                    busy?.kind === 'download' && busy.id === certificate.id
                  const certError =
                    actionError?.key === key ? actionError.message : ''

                  return (
                    <li
                      key={certificate.id}
                      className="flex min-w-0 flex-col rounded-lg border border-border bg-surface p-5 shadow-sm"
                    >
                      <div className="flex items-start gap-3">
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-strong/10 text-primary-strong">
                          <CheckCircle size={22} aria-hidden="true" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <h3 className="break-words text-base font-semibold text-text">
                            {certificate.course_title}
                          </h3>
                          <p className="mt-1 break-words text-sm text-text-muted">
                            Guru/penyelenggara: {certificate.teacher_name}
                          </p>
                        </div>
                      </div>

                      <dl className="mt-4 grid gap-3 rounded-md bg-canvas p-3 text-sm sm:grid-cols-2">
                        <div className="min-w-0">
                          <dt className="text-xs text-text-muted">
                            Nomor sertifikat
                          </dt>
                          <dd className="mt-1 break-all font-mono text-xs font-medium text-text">
                            {certificate.certificate_number}
                          </dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="text-xs text-text-muted">
                            Tanggal terbit
                          </dt>
                          <dd className="mt-1 font-medium text-text">
                            {formatDateWib(certificate.issued_at)}
                          </dd>
                        </div>
                      </dl>

                      <div className="mt-4 border-t border-border pt-4">
                        <Button
                          type="button"
                          className="w-full sm:w-auto"
                          loading={isBusy}
                          disabled={busy !== null}
                          onClick={() => void handleDownload(certificate)}
                        >
                          {isBusy ? 'Menyiapkan PDF...' : 'Unduh PDF'}
                        </Button>
                        {certError && (
                          <p
                            role="alert"
                            className="mt-3 break-words rounded-md border border-danger/30 bg-danger/5 p-3 text-sm text-danger"
                          >
                            {certError}
                          </p>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          <section aria-labelledby="siap-diterbitkan-heading">
            <div>
              <h2
                id="siap-diterbitkan-heading"
                className="text-lg font-semibold text-text"
              >
                Siap diterbitkan
              </h2>
              <p className="mt-1 text-sm text-text-muted">
                Kursus yang telah memenuhi seluruh syarat penyelesaian.
              </p>
            </div>

            {eligibleCourses.length === 0 ? (
              <div className="mt-4">
                <EmptyState
                  title="Belum ada kursus yang siap diterbitkan"
                  description="Penuhi seluruh pelajaran wajib dan kuis modul untuk membuka penerbitan sertifikat."
                />
              </div>
            ) : (
              <ul className="mt-4 grid gap-4 lg:grid-cols-2">
                {eligibleCourses.map((course) => {
                  const key = `issue:${course.course_id}`
                  const isBusy =
                    busy?.kind === 'issue' && busy.id === course.course_id
                  const issueError =
                    actionError?.key === key ? actionError.message : ''

                  return (
                    <li
                      key={course.course_id}
                      className="flex min-w-0 flex-col rounded-lg border border-border bg-surface p-5 shadow-sm"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="break-words text-base font-semibold text-text">
                            {course.title}
                          </h3>
                          <p className="mt-1 break-words text-sm text-text-muted">
                            Guru/penyelenggara: {course.teacher_name}
                          </p>
                        </div>
                        <Badge tone="success">Memenuhi syarat</Badge>
                      </div>
                      <p className="mt-3 flex-1 text-sm text-text-muted">
                        {course.lessons_completed}/{course.lessons_total}{' '}
                        pelajaran wajib selesai dan {course.quizzes_passed}/
                        {course.quizzes_total} kuis modul lulus.
                      </p>
                      <div className="mt-4 border-t border-border pt-4">
                        <Button
                          type="button"
                          className="w-full sm:w-auto"
                          loading={isBusy}
                          disabled={busy !== null}
                          onClick={() => void handleIssue(course)}
                        >
                          {isBusy
                            ? 'Menerbitkan sertifikat...'
                            : 'Terbitkan sertifikat'}
                        </Button>
                        {issueError && (
                          <p
                            role="alert"
                            className="mt-3 break-words rounded-md border border-danger/30 bg-danger/5 p-3 text-sm text-danger"
                          >
                            {issueError}
                          </p>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          {inProgressCourses.length > 0 && (
            <section aria-labelledby="dalam-proses-heading">
              <div>
                <h2
                  id="dalam-proses-heading"
                  className="text-lg font-semibold text-text"
                >
                  Dalam proses
                </h2>
                <p className="mt-1 text-sm text-text-muted">
                  Selesaikan syarat berikut agar sertifikat dapat diterbitkan.
                </p>
              </div>

              <ul className="mt-4 space-y-3">
                {inProgressCourses.map((course) => {
                  const progress = Math.min(
                    100,
                    Math.max(0, course.progress_percent),
                  )
                  return (
                    <li
                      key={course.course_id}
                      className="rounded-lg border border-border bg-surface p-4 shadow-sm sm:p-5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="break-words text-base font-semibold text-text">
                            {course.title}
                          </h3>
                          <p className="mt-1 break-words text-sm text-text-muted">
                            Guru/penyelenggara: {course.teacher_name}
                          </p>
                        </div>
                        <Badge tone="neutral">Belum memenuhi syarat</Badge>
                      </div>

                      <div className="mt-4">
                        <div className="flex items-center justify-between gap-3 text-sm">
                          <span className="text-text-muted">
                            Progres belajar
                          </span>
                          <span className="font-medium text-text">
                            {progress}%
                          </span>
                        </div>
                        <div
                          role="progressbar"
                          aria-label={`Progres belajar ${course.title}`}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={progress}
                          className="mt-2 h-2 overflow-hidden rounded-full bg-surface-muted"
                        >
                          <div
                            className="h-full rounded-full bg-primary-strong"
                            style={{ width: `${progress}%` }}
                          />
                        </div>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                        <div className="space-y-1 text-sm text-text-muted">
                          <p>
                            Pelajaran wajib:{' '}
                            <span className="font-medium text-text">
                              {course.lessons_completed}/
                              {course.lessons_total} selesai
                            </span>
                          </p>
                          <p>
                            Kuis modul:{' '}
                            <span className="font-medium text-text">
                              {course.quizzes_passed}/{course.quizzes_total}{' '}
                              lulus
                            </span>
                          </p>
                        </div>
                        <Link
                          to={`/siswa/kursus/${course.slug}/belajar`}
                          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-border bg-surface px-3 text-sm font-medium text-text transition-colors hover:bg-surface-muted/30"
                        >
                          Lanjut belajar
                          <ArrowRight size={15} aria-hidden="true" />
                        </Link>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  )
}
