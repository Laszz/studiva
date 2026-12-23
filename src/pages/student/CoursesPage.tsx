import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { CheckCircle, Clock, Lock, PlayCircle } from '@phosphor-icons/react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Spinner } from '../../components/ui/Spinner'

type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info'
type AccessSource = 'lifetime' | 'subscription'
type FilterKey = 'all' | 'not_started' | 'in_progress' | 'completed' | 'locked'

type CategoryRef = { name: string }

type CourseRef = {
  id: string
  title: string
  slug: string
  status: string
  access_type: AccessSource
  thumbnail_path: string | null
  categories: CategoryRef | CategoryRef[] | null
}

type EnrollmentRow = {
  course_id: string
  access_source: AccessSource
  created_at: string
  courses: CourseRef | CourseRef[] | null
}

type ProgressRow = {
  course_id: string
  progress_percent: number
  completed_at: string | null
  updated_at: string
}

type SubscriptionRow = {
  id: string
  status: string
  expires_at: string
}

type CourseItem = {
  id: string
  title: string
  slug: string
  source: AccessSource
  accessible: boolean
  progress: number
  completed: boolean
  updatedAt: string
  categoryName: string | null
  thumbnailUrl: string | null
}

const filterOptions: { key: FilterKey; label: string }[] = [
  { key: 'all', label: 'Semua' },
  { key: 'not_started', label: 'Belum dimulai' },
  { key: 'in_progress', label: 'Sedang dipelajari' },
  { key: 'completed', label: 'Selesai' },
  { key: 'locked', label: 'Terkunci' },
]

function first<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null
  return Array.isArray(value) ? value[0] ?? null : value
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(100, Math.max(0, Math.round(value)))
}

function timeValue(value: string): number {
  const time = new Date(value).getTime()
  return Number.isNaN(time) ? 0 : time
}

function statusKey(item: CourseItem): FilterKey {
  if (!item.accessible) return 'locked'
  if (item.completed) return 'completed'
  if (item.progress > 0) return 'in_progress'
  return 'not_started'
}

function isSubscriptionActive(row: SubscriptionRow, now: number): boolean {
  return row.status === 'active' && new Date(row.expires_at).getTime() > now
}

export default function StudentCoursesPage() {
  const { profile } = useAuth()
  const userId = profile?.id
  const [courses, setCourses] = useState<CourseItem[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [filter, setFilter] = useState<FilterKey>('all')

  useEffect(() => {
    if (!userId) return
    let active = true

    const load = async () => {
      setLoading(true)
      setError('')

      const [enrollmentResult, progressResult, subscriptionResult, courseResult] =
        await Promise.all([
          supabase
            .from('enrollments')
            .select(
              'course_id, access_source, created_at, courses(id, title, slug, status, access_type, thumbnail_path, categories(name))',
            )
            .eq('user_id', userId)
            .is('revoked_at', null)
            .order('created_at', { ascending: false }),
          supabase
            .from('course_progress')
            .select('course_id, progress_percent, completed_at, updated_at')
            .eq('user_id', userId),
          supabase
            .from('subscriptions')
            .select('id, status, expires_at')
            .eq('user_id', userId),
          supabase
            .from('courses')
            .select(
              'id, title, slug, status, access_type, thumbnail_path, categories(name)',
            )
            .eq('status', 'published')
            .eq('access_type', 'subscription')
            .order('title'),
        ])

      if (!active) return

      if (
        enrollmentResult.error ||
        progressResult.error ||
        subscriptionResult.error ||
        courseResult.error
      ) {
        setError('Daftar kursus gagal dimuat. Coba lagi.')
        setLoading(false)
        return
      }

      const now = Date.now()
      const subscriptions = (subscriptionResult.data ?? []) as SubscriptionRow[]
      const hasActiveSubscription = subscriptions.some((row) =>
        isSubscriptionActive(row, now),
      )
      const progressByCourse = new Map(
        ((progressResult.data ?? []) as ProgressRow[]).map((row) => [
          row.course_id,
          row,
        ]),
      )
      const subscriptionCourses = (courseResult.data ?? []) as CourseRef[]
      const items = new Map<string, CourseItem>()

      const buildItem = (
        course: CourseRef,
        source: AccessSource,
        accessible: boolean,
        enrolledAt: string | null,
      ): CourseItem => {
        const progress = progressByCourse.get(course.id)
        return {
          id: course.id,
          title: course.title,
          slug: course.slug,
          source,
          accessible,
          progress: clampPercent(progress?.progress_percent ?? 0),
          completed: Boolean(progress?.completed_at),
          updatedAt: progress?.updated_at ?? enrolledAt ?? '',
          categoryName: first(course.categories)?.name ?? null,
          thumbnailUrl: course.thumbnail_path
            ? supabase.storage
                .from('course-thumbnails')
                .getPublicUrl(course.thumbnail_path).data.publicUrl
            : null,
        }
      }

      const upsert = (
        course: CourseRef,
        source: AccessSource,
        accessible: boolean,
        enrolledAt: string | null = null,
      ) => {
        const existing = items.get(course.id)
        if (existing?.source === 'lifetime' && source !== 'lifetime') return
        if (existing && source !== 'lifetime' && !accessible) return
        items.set(course.id, buildItem(course, source, accessible, enrolledAt))
      }

      if (hasActiveSubscription) {
        for (const course of subscriptionCourses) {
          upsert(course, 'subscription', true)
        }
      }

      for (const row of (enrollmentResult.data ?? []) as EnrollmentRow[]) {
        const course = first(row.courses)
        if (!course || course.status !== 'published') continue
        if (row.access_source === 'lifetime') {
          upsert(course, 'lifetime', true, row.created_at)
        } else if (course.access_type === 'subscription') {
          upsert(
            course,
            'subscription',
            hasActiveSubscription,
            row.created_at,
          )
        }
      }

      if (!hasActiveSubscription) {
        for (const course of subscriptionCourses) {
          if (items.has(course.id)) continue
          if (progressByCourse.has(course.id)) {
            upsert(course, 'subscription', false)
          }
        }
      }

      const list = [...items.values()].sort((a, b) => {
        if (a.accessible !== b.accessible) return a.accessible ? -1 : 1
        const dateDiff = timeValue(b.updatedAt) - timeValue(a.updatedAt)
        if (dateDiff !== 0) return dateDiff
        return a.title.localeCompare(b.title, 'id')
      })

      setCourses(list)
      setLoading(false)
    }

    void load()
    return () => {
      active = false
    }
  }, [userId, reloadKey])

  if (!profile) return null

  if (loading) {
    return <Spinner label="Memuat kursus saya…" />
  }

  if (error || !courses) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold text-text">Kursus Saya</h1>
        <p role="alert" className="text-sm text-danger">
          {error || 'Daftar kursus tidak tersedia.'}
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

  const counts: Record<FilterKey, number> = {
    all: courses.length,
    not_started: 0,
    in_progress: 0,
    completed: 0,
    locked: 0,
  }
  for (const course of courses) {
    counts[statusKey(course)] += 1
  }
  const filtered =
    filter === 'all'
      ? courses
      : courses.filter((course) => statusKey(course) === filter)

  return (
    <div className="space-y-6">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold text-text">Kursus Saya</h1>
        <p className="mt-1 text-base text-text-muted">
          Kursus lifetime yang sudah dibeli dan kursus langganan yang dapat kamu
          akses.
        </p>
      </div>

      {courses.length === 0 ? (
        <EmptyState
          title="Belum ada kursus"
          description="Kursus yang kamu beli atau ikuti dengan langganan aktif akan muncul di sini."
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
        <>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter status kursus">
            {filterOptions.map((option) => {
              const selected = filter === option.key
              return (
                <button
                  key={option.key}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setFilter(option.key)}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-md border px-3 text-sm font-medium transition-colors ${
                    selected
                      ? 'border-primary-strong bg-primary-strong text-white'
                      : 'border-border bg-surface text-text hover:bg-surface-muted/20'
                  }`}
                >
                  {option.label}
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs ${
                      selected
                        ? 'bg-white/20 text-white'
                        : 'bg-surface-muted/40 text-text-muted'
                    }`}
                  >
                    {counts[option.key]}
                  </span>
                </button>
              )
            })}
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              title="Tidak ada kursus untuk filter ini"
              description="Coba pilih status lain untuk melihat kursusmu."
              action={
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setFilter('all')}
                >
                  Tampilkan semua
                </Button>
              }
            />
          ) : (
            <section aria-labelledby="daftar-kursus">
              <h2 id="daftar-kursus" className="sr-only">
                Daftar kursus
              </h2>
              <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {filtered.map((course) => {
                  const sourceLabel =
                    course.source === 'lifetime' ? 'Lifetime' : 'Langganan'
                  const sourceTone: Tone =
                    course.source === 'lifetime' ? 'success' : 'info'
                  const statusLabel = course.accessible
                    ? 'Akses aktif'
                    : 'Terkunci'
                  const statusTone: Tone = course.accessible
                    ? 'success'
                    : 'danger'

                  return (
                    <li key={course.id} className="min-w-0">
                      <article className="flex h-full min-w-0 flex-col overflow-hidden rounded-lg border border-border bg-surface">
                        <div className="relative aspect-video overflow-hidden bg-gradient-to-br from-primary-strong via-primary to-accent">
                          <div className="flex h-full w-full items-center justify-center text-white/85">
                            <PlayCircle size={44} aria-hidden="true" />
                          </div>
                          {course.thumbnailUrl && (
                            <img
                              src={course.thumbnailUrl}
                              alt=""
                              loading="lazy"
                              decoding="async"
                              width={640}
                              height={360}
                              onError={(event) => {
                                event.currentTarget.hidden = true
                              }}
                              className="absolute inset-0 h-full w-full object-cover"
                            />
                          )}
                        </div>

                        <div className="flex flex-1 flex-col p-4">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge tone={sourceTone}>{sourceLabel}</Badge>
                            <Badge tone={statusTone}>
                              {course.accessible ? (
                                <CheckCircle
                                  size={14}
                                  className="mr-1"
                                  aria-hidden="true"
                                />
                              ) : (
                                <Lock
                                  size={14}
                                  className="mr-1"
                                  aria-hidden="true"
                                />
                              )}
                              {statusLabel}
                            </Badge>
                          </div>

                          <h3 className="mt-3 break-words text-lg font-semibold text-text">
                            {course.title}
                          </h3>
                          {course.categoryName && (
                            <p className="mt-1 text-sm text-text-muted">
                              {course.categoryName}
                            </p>
                          )}

                          <div className="mt-auto pt-5">
                            <div className="flex items-center justify-between gap-2 text-sm">
                              <span className="flex items-center gap-1.5 text-text-muted">
                                <Clock size={16} aria-hidden="true" />
                                Progres belajar
                              </span>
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

                            {course.accessible ? (
                              <Link
                                to={`/siswa/kursus/${course.slug}/belajar`}
                                className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-primary-strong px-4 text-sm font-medium text-white transition-colors hover:bg-primary"
                              >
                                <PlayCircle size={18} aria-hidden="true" />
                                {course.progress > 0
                                  ? 'Lanjutkan belajar'
                                  : 'Mulai belajar'}
                              </Link>
                            ) : (
                              <div className="mt-4 space-y-3">
                                <p className="text-sm text-text-muted">
                                  Langganan tidak aktif. Progres tetap
                                  tersimpan; perpanjang langganan untuk membuka
                                  kembali pemutaran.
                                </p>
                                <Link
                                  to="/langganan"
                                  className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md border border-border bg-surface px-4 text-sm font-medium text-primary-strong transition-colors hover:bg-surface-muted/30"
                                >
                                  Perpanjang langganan
                                </Link>
                              </div>
                            )}
                          </div>
                        </div>
                      </article>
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
