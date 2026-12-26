import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import {
  ArrowRight,
  CheckCircle,
  Clock,
  Lock,
  PlayCircle,
} from '@phosphor-icons/react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { NotificationBell } from '../../components/NotificationBell'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Spinner } from '../../components/ui/Spinner'
import { formatDate } from '../../lib/format'

type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info'

type CourseRef = {
  id: string
  title: string
  slug: string
  status: string
  access_type: string
}

type EnrollmentRow = {
  course_id: string
  access_source: 'lifetime' | 'subscription'
  created_at: string
  courses: CourseRef | CourseRef[] | null
}

type CourseProgressRow = {
  course_id: string
  progress_percent: number
  updated_at: string
}

type PlanRef = {
  name: string
}

type SubscriptionRow = {
  id: string
  status: string
  started_at: string
  expires_at: string
  created_at: string
  plans: PlanRef | PlanRef[] | null
}

type CertificateRow = {
  id: string
  certificate_number: string
  issued_at: string
  revoked_at: string | null
  courses: { title: string; slug: string } | { title: string; slug: string }[] | null
}

type LessonRef = {
  id: string
  title: string
  archived_at: string | null
  course_sections:
    | {
        course_id: string
        archived_at: string | null
        courses: CourseRef | CourseRef[] | null
      }
    | {
        course_id: string
        archived_at: string | null
        courses: CourseRef | CourseRef[] | null
      }[]
    | null
}

type LessonProgressRow = {
  lesson_id: string
  updated_at: string
  lessons: LessonRef | LessonRef[] | null
}

type AccessibleCourse = {
  id: string
  title: string
  slug: string
  accessSource: 'lifetime' | 'subscription'
  progress: number
  updatedAt: string
}

type ContinueLesson = {
  lessonId: string
  lessonTitle: string
  courseTitle: string
  courseSlug: string
}

type SubscriptionView = {
  label: string
  short: string
  tone: Tone
  locked: boolean
  message: string
  planName: string | null
  dateLabel: string | null
  dateValue: string | null
  ctaLabel: string
  ctaTo: string
}

type DashboardData = {
  courses: AccessibleCourse[]
  certificates: CertificateRow[]
  subscription: SubscriptionView
  continueLesson: ContinueLesson | null
}

function first<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null
  return Array.isArray(value) ? value[0] ?? null : value
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(100, Math.max(0, Math.round(value)))
}

function getSubscriptionView(rows: SubscriptionRow[]): SubscriptionView {
  const now = Date.now()
  const latest = rows[0] ?? null
  const active = rows.find(
    (row) =>
      row.status === 'active' && new Date(row.expires_at).getTime() > now,
  )
  const expired = rows.find(
    (row) =>
      row.status === 'expired' ||
      (row.status === 'active' && new Date(row.expires_at).getTime() <= now),
  )

  if (active) {
    const plan = first(active.plans)
    return {
      label: 'Langganan aktif',
      short: 'Aktif',
      tone: 'success',
      locked: false,
      message:
        'Akses kursus langganan mengikuti masa aktif paket. Progres belajarmu tetap tersimpan.',
      planName: plan?.name ?? null,
      dateLabel: 'Aktif sampai',
      dateValue: formatDate(active.expires_at),
      ctaLabel: 'Lihat langganan',
      ctaTo: '/siswa/langganan',
    }
  }

  if (latest?.status === 'pending') {
    const plan = first(latest.plans)
    return {
      label: 'Menunggu pembayaran',
      short: 'Tertunda',
      tone: 'warning',
      locked: true,
      message:
        'Materi kursus langganan masih terkunci sampai pembayaran dikonfirmasi.',
      planName: plan?.name ?? null,
      dateLabel: 'Batas pembayaran',
      dateValue: formatDate(latest.expires_at),
      ctaLabel: 'Lihat status',
      ctaTo: `/pembayaran/${latest.id}`,
    }
  }

  if (expired) {
    const plan = first(expired.plans)
    return {
      label: 'Langganan kedaluwarsa',
      short: 'Terkunci',
      tone: 'danger',
      locked: true,
      message:
        'Daftar paket dapat dipilih kembali untuk membuka akses kursus langganan.',
      planName: plan?.name ?? null,
      dateLabel: 'Berakhir',
      dateValue: formatDate(expired.expires_at),
      ctaLabel: 'Pilih paket lagi',
      ctaTo: '/langganan',
    }
  }

  if (latest?.status === 'cancelled') {
    const plan = first(latest.plans)
    return {
      label: 'Langganan tidak aktif',
      short: 'Terkunci',
      tone: 'neutral',
      locked: true,
      message:
        'Langganan sebelumnya dibatalkan. Pilih paket untuk membuka akses kembali.',
      planName: plan?.name ?? null,
      dateLabel: null,
      dateValue: null,
      ctaLabel: 'Pilih paket',
      ctaTo: '/langganan',
    }
  }

  return {
    label: 'Belum berlangganan',
    short: 'Belum aktif',
    tone: 'neutral',
    locked: true,
    message:
      'Kursus lifetime tetap dapat diakses. Pilih paket untuk membuka kursus langganan.',
    planName: null,
    dateLabel: null,
    dateValue: null,
    ctaLabel: 'Lihat paket',
    ctaTo: '/langganan',
  }
}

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
    <div className="rounded-lg border border-border bg-surface p-4">
      <dt className="text-sm text-text-muted">{label}</dt>
      <dd className="mt-1 text-2xl font-semibold text-text">{value}</dd>
      {hint && <p className="mt-1 truncate text-xs text-text-muted">{hint}</p>}
    </div>
  )
}

function QuickLink({
  to,
  title,
  description,
  icon,
}: {
  to: string
  title: string
  description: string
  icon: React.ReactNode
}) {
  return (
    <Link
      to={to}
      className="flex min-h-11 items-start justify-between gap-3 rounded-lg border border-border bg-surface p-4 transition-colors hover:bg-surface-muted/20"
    >
      <span className="flex min-w-0 items-start gap-3">
        <span className="mt-0.5 text-primary-strong" aria-hidden="true">
          {icon}
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-medium text-text">{title}</span>
          <span className="mt-1 block text-sm text-text-muted">
            {description}
          </span>
        </span>
      </span>
      <ArrowRight
        size={18}
        className="mt-0.5 shrink-0 text-primary-strong"
        aria-hidden="true"
      />
    </Link>
  )
}

export default function StudentDashboardPage() {
  const { profile } = useAuth()
  const userId = profile?.id
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    if (!userId) return
    let active = true

    const load = async () => {
      setLoading(true)
      setError('')

      const [enrollmentResult, progressResult, subscriptionResult, certificateResult] =
        await Promise.all([
          supabase
            .from('enrollments')
            .select(
              'course_id, access_source, created_at, courses(id, title, slug, status, access_type)',
            )
            .eq('user_id', userId)
            .is('revoked_at', null)
            .order('created_at', { ascending: false }),
          supabase
            .from('course_progress')
            .select('course_id, progress_percent, updated_at')
            .eq('user_id', userId),
          supabase
            .from('subscriptions')
            .select(
              'id, status, started_at, expires_at, created_at, plans(name)',
            )
            .eq('user_id', userId)
            .order('created_at', { ascending: false }),
          supabase
            .from('certificates')
            .select('id, certificate_number, issued_at, revoked_at, courses(title, slug)')
            .eq('user_id', userId)
            .is('revoked_at', null)
            .order('issued_at', { ascending: false }),
        ])

      if (!active) return

      if (
        enrollmentResult.error ||
        progressResult.error ||
        subscriptionResult.error ||
        certificateResult.error
      ) {
        setError('Ringkasan belajar gagal dimuat. Coba lagi.')
        setLoading(false)
        return
      }

      const subscriptions = (subscriptionResult.data ?? []) as SubscriptionRow[]
      const subscription = getSubscriptionView(subscriptions)
      const subscriptionActive = subscription.label === 'Langganan aktif'
      const progressRows = (progressResult.data ?? []) as CourseProgressRow[]
      const progressByCourse = new Map(
        progressRows.map((row) => [row.course_id, row]),
      )

      const courses = ((enrollmentResult.data ?? []) as EnrollmentRow[])
        .reduce<AccessibleCourse[]>((items, row) => {
          const course = first(row.courses)
          if (!course || course.status !== 'published') return items
          if (row.access_source === 'subscription' && !subscriptionActive)
            return items
          const progress = progressByCourse.get(course.id)
          items.push({
            id: course.id,
            title: course.title,
            slug: course.slug,
            accessSource: row.access_source,
            progress: clampPercent(progress?.progress_percent ?? 0),
            updatedAt: progress?.updated_at ?? row.created_at,
          })
          return items
        }, [])
        .sort(
          (a, b) =>
            new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
        )

      const accessibleIds = new Set(courses.map((course) => course.id))

      const latestResult = await supabase
        .from('lesson_progress')
        .select(
          'lesson_id, updated_at, lessons(id, title, archived_at, course_sections(course_id, archived_at, courses(id, title, slug, status, access_type)))',
        )
        .eq('user_id', userId)
        .order('updated_at', { ascending: false })
        .limit(50)

      if (!active) return

      if (latestResult.error) {
        setError('Ringkasan belajar gagal dimuat. Coba lagi.')
        setLoading(false)
        return
      }

      let continueLesson: ContinueLesson | null = null
      for (const row of (latestResult.data ?? []) as LessonProgressRow[]) {
        const lesson = first(row.lessons)
        if (!lesson || lesson.archived_at) continue
        const section = first(lesson.course_sections)
        if (!section || section.archived_at) continue
        const course = first(section.courses)
        if (
          !course ||
          course.status !== 'published' ||
          !accessibleIds.has(course.id)
        )
          continue
        continueLesson = {
          lessonId: row.lesson_id,
          lessonTitle: lesson.title,
          courseTitle: course.title,
          courseSlug: course.slug,
        }
        break
      }

      setData({
        courses,
        certificates: (certificateResult.data ?? []) as CertificateRow[],
        subscription,
        continueLesson,
      })
      setLoading(false)
    }

    void load()
    return () => {
      active = false
    }
  }, [userId, reloadKey])

  if (!profile) return null

  if (loading) {
    return <Spinner label="Memuat ringkasan belajar…" />
  }

  if (error || !data) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold text-text">Ringkasan Siswa</h1>
        <p role="alert" className="text-sm text-danger">
          {error || 'Ringkasan belajar tidak tersedia.'}
        </p>
        <Button
          type="button"
          variant="secondary"
          onClick={() => setReloadKey((value) => value + 1)}
        >
          Coba lagi
        </Button>
      </div>
    )
  }

  const { courses, certificates, subscription, continueLesson } = data
  const averageProgress = courses.length
    ? Math.round(
        courses.reduce((sum, course) => sum + course.progress, 0) /
          courses.length,
      )
    : 0
  const latestCertificate = certificates[0] ?? null
  const startCourse = courses[0] ?? null
  const continueTo = continueLesson
    ? `/siswa/kursus/${continueLesson.courseSlug}/belajar?lesson=${continueLesson.lessonId}`
    : startCourse
      ? `/siswa/kursus/${startCourse.slug}/belajar`
      : null

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold text-text">Ringkasan Siswa</h1>
          <p className="mt-1 text-base text-text-muted">
            Halo, {profile.full_name || 'Siswa'}. Lanjutkan belajar dan pantau
            akses kursusmu di sini.
          </p>
        </div>
        <NotificationBell
          userId={profile.id}
          allHref="/siswa/notifikasi"
          linkFor={(item) =>
            item.type.startsWith('payment_')
              ? '/siswa/transaksi'
              : item.type.startsWith('subscription_')
                ? '/siswa/langganan'
                : '/siswa/notifikasi'
          }
        />
      </div>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Kursus diakses" value={courses.length} />
        <StatCard label="Progres belajar" value={`${averageProgress}%`} />
        <StatCard
          label="Sertifikat"
          value={certificates.length}
          hint={
            latestCertificate
              ? first(latestCertificate.courses)?.title ?? 'Sertifikat terbaru'
              : 'Belum ada sertifikat'
          }
        />
        <StatCard
          label="Status langganan"
          value={subscription.short}
          hint={subscription.planName ?? 'Lihat paket'}
        />
      </dl>

      {continueLesson ? (
        <section
          aria-labelledby="lanjutkan-belajar"
          className="rounded-lg border border-border bg-surface p-5"
        >
          <p className="text-sm text-text-muted">Terakhir dipelajari</p>
          <h2
            id="lanjutkan-belajar"
            className="mt-1 text-xl font-semibold text-text"
          >
            {continueLesson.lessonTitle}
          </h2>
          <p className="mt-1 text-sm text-text-muted">
            {continueLesson.courseTitle}
          </p>
          <Link
            to={continueTo!}
            className="mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-primary-strong px-4 text-base font-medium text-white transition-colors hover:bg-primary"
          >
            <PlayCircle size={20} aria-hidden="true" />
            Lanjutkan belajar
          </Link>
        </section>
      ) : startCourse ? (
        <section
          aria-labelledby="mulai-belajar"
          className="rounded-lg border border-border bg-surface p-5"
        >
          <p className="text-sm text-text-muted">Kursus siap dipelajari</p>
          <h2
            id="mulai-belajar"
            className="mt-1 text-xl font-semibold text-text"
          >
            {startCourse.title}
          </h2>
          <Link
            to={continueTo!}
            className="mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-primary-strong px-4 text-base font-medium text-white transition-colors hover:bg-primary"
          >
            <PlayCircle size={20} aria-hidden="true" />
            Mulai belajar
          </Link>
        </section>
      ) : null}

      <section
        aria-labelledby="status-langganan"
        className="rounded-lg border border-border bg-surface p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm text-text-muted">Status langganan</p>
            <h2
              id="status-langganan"
              className="mt-1 text-xl font-semibold text-text"
            >
              {subscription.label}
            </h2>
          </div>
          <Badge tone={subscription.tone}>
            {subscription.locked ? (
              <Lock size={14} className="mr-1" aria-hidden="true" />
            ) : (
              <CheckCircle size={14} className="mr-1" aria-hidden="true" />
            )}
            {subscription.locked ? 'Terkunci' : 'Terbuka'}
          </Badge>
        </div>

        <p className="mt-3 text-sm text-text-muted">{subscription.message}</p>

        {(subscription.planName || subscription.dateValue) && (
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            {subscription.planName && (
              <div>
                <dt className="text-text-muted">Paket</dt>
                <dd className="mt-0.5 font-medium text-text">
                  {subscription.planName}
                </dd>
              </div>
            )}
            {subscription.dateLabel && subscription.dateValue && (
              <div>
                <dt className="text-text-muted">{subscription.dateLabel}</dt>
                <dd className="mt-0.5 font-medium text-text">
                  {subscription.dateValue}
                </dd>
              </div>
            )}
          </dl>
        )}

        <Link
          to={subscription.ctaTo}
          className="mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-border bg-surface px-4 text-sm font-medium text-text transition-colors hover:bg-surface-muted/30"
        >
          {subscription.ctaLabel}
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </section>

      <nav aria-label="Tautan cepat" className="space-y-3">
        <h2 className="text-sm font-medium text-text">Tautan cepat</h2>
        <div className="grid gap-3 md:grid-cols-3">
          <QuickLink
            to="/siswa/kursus"
            title="Kursus saya"
            description={`${courses.length} kursus dapat diakses.`}
            icon={<PlayCircle size={20} aria-hidden="true" />}
          />
          <QuickLink
            to="/siswa/langganan"
            title="Langganan saya"
            description={subscription.label}
            icon={<Clock size={20} aria-hidden="true" />}
          />
          <QuickLink
            to="/siswa/sertifikat"
            title="Sertifikat"
            description={
              certificates.length
                ? `${certificates.length} sertifikat tersedia.`
                : 'Belum ada sertifikat.'
            }
            icon={<CheckCircle size={20} aria-hidden="true" />}
          />
        </div>
      </nav>

      <section aria-labelledby="kursus-diakses" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2
            id="kursus-diakses"
            className="text-lg font-semibold text-text"
          >
            Kursus yang dapat diakses
          </h2>
          {courses.length > 0 && (
            <Link
              to="/siswa/kursus"
              className="text-sm font-medium text-primary-strong hover:underline"
            >
              Lihat semua
            </Link>
          )}
        </div>

        {courses.length === 0 ? (
          <EmptyState
            title="Belum ada kursus yang dapat diakses"
            description="Jelajahi katalog atau pilih paket langganan untuk mulai belajar."
            action={
              <Link
                to="/katalog"
                className="inline-flex min-h-11 items-center justify-center rounded-md bg-primary-strong px-4 text-sm font-medium text-white transition-colors hover:bg-primary"
              >
                Jelajahi katalog
              </Link>
            }
          />
        ) : (
          <ul className="space-y-3">
            {courses.slice(0, 4).map((course) => (
              <li
                key={course.id}
                className="rounded-lg border border-border bg-surface p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="break-words text-base font-semibold text-text">
                      {course.title}
                    </h3>
                    <div className="mt-2">
                      <Badge
                        tone={
                          course.accessSource === 'lifetime'
                            ? 'success'
                            : 'info'
                        }
                      >
                        {course.accessSource === 'lifetime'
                          ? 'Lifetime'
                          : 'Langganan'}
                      </Badge>
                    </div>
                  </div>
                  <Link
                    to={`/siswa/kursus/${course.slug}/belajar`}
                    className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-md border border-border bg-surface px-4 text-sm font-medium text-primary-strong transition-colors hover:bg-surface-muted/30"
                  >
                    {course.progress > 0 ? 'Lanjutkan' : 'Mulai belajar'}
                  </Link>
                </div>
                <div className="mt-4">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="text-text-muted">Progres</span>
                    <span className="font-medium text-text">
                      {course.progress}%
                    </span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label={`Progres ${course.title}`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={course.progress}
                    className="mt-2 h-2 overflow-hidden rounded-full bg-surface-muted/40"
                  >
                    <div
                      className="h-full rounded-full bg-primary-strong"
                      style={{ width: `${course.progress}%` }}
                    />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
