import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import {
  ArrowRight,
  BookOpen,
  CheckCircle,
  Clock,
  GraduationCap,
  Star,
} from '@phosphor-icons/react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { formatDate, formatRupiah } from '../../lib/format'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Spinner } from '../../components/ui/Spinner'
import NotFoundPage from '../NotFoundPage'

type Level = 'beginner' | 'intermediate' | 'advanced'
type AccessType = 'lifetime' | 'subscription'

type RawCourse = {
  id: string
  title: string
  slug: string
  description: string | null
  level: Level
  access_type: AccessType
  price: number | null
  thumbnail_path: string | null
  teacher_id: string
  categories:
    | { name: string; slug: string }
    | { name: string; slug: string }[]
    | null
}

type Lesson = {
  id: string
  title: string
  duration_seconds: number
  order_index: number
  is_preview: boolean
}

type Section = {
  id: string
  title: string
  description: string | null
  order_index: number
  lessons: Lesson[]
}

type Teacher = {
  display_name: string
  bio: string | null
  expertise: string | null
}

type Review = {
  id: string
  rating: number
  comment: string | null
  created_at: string
}

type CourseDetail = {
  id: string
  title: string
  slug: string
  description: string | null
  level: Level
  access_type: AccessType
  price: number | null
  thumbnailUrl: string | null
  categoryName: string | null
  teacher: Teacher | null
  sections: Section[]
  lessons: Lesson[]
  reviews: Review[]
}

const LEVEL_LABEL: Record<Level, string> = {
  beginner: 'Pemula',
  intermediate: 'Menengah',
  advanced: 'Lanjutan',
}

function getCategory(
  value: RawCourse['categories'],
): { name: string; slug: string } | null {
  if (!value) return null
  return Array.isArray(value) ? (value[0] ?? null) : value
}

function formatRating(value: number): string {
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(value)
}

function formatDuration(seconds: number): string {
  if (seconds <= 0) return 'Durasi belum tersedia'
  const minutes = Math.round(seconds / 60)
  if (minutes < 1) return `${seconds} dtk`
  if (minutes < 60) return `${minutes} mnt`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest > 0 ? `${hours} jam ${rest} mnt` : `${hours} jam`
}

function Stars({ rating }: { rating: number }) {
  const rounded = Math.round(rating)
  return (
    <span
      className="inline-flex items-center gap-0.5"
      aria-label={`Rating ${formatRating(rating)} dari 5`}
    >
      {[1, 2, 3, 4, 5].map((value) => (
        <Star
          key={value}
          size={16}
          weight={value <= rounded ? 'fill' : 'regular'}
          className={value <= rounded ? 'text-warning' : 'text-border'}
          aria-hidden="true"
        />
      ))}
    </span>
  )
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'G'
  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}

export default function CourseDetailPage() {
  const { slug = '' } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const { session, profile, loading: authLoading } = useAuth()

  const [course, setCourse] = useState<CourseDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [accessSource, setAccessSource] = useState<
    'lifetime' | 'subscription' | null
  >(null)
  const [buying, setBuying] = useState(false)
  const [buyError, setBuyError] = useState('')

  useEffect(() => {
    let active = true

    const load = async () => {
      setLoading(true)
      setError('')
      setNotFound(false)
      setCourse(null)
      setBuyError('')
      setAccessSource(null)

      try {
        const { data: rawCourse, error: courseError } = await supabase
          .from('courses')
          .select(
            'id, title, slug, description, level, access_type, price, thumbnail_path, teacher_id, categories(name, slug)',
          )
          .eq('slug', slug)
          .eq('status', 'published')
          .maybeSingle()

        if (!active) return
        if (courseError) {
          setError('Detail kursus gagal dimuat. Coba lagi.')
          return
        }
        if (!rawCourse) {
          setNotFound(true)
          return
        }

        const teacherResult = await supabase
          .from('teacher_profiles')
          .select('display_name, bio, expertise')
          .eq('user_id', rawCourse.teacher_id)
          .maybeSingle()

        const reviewsResult = await supabase
          .from('public_reviews')
          .select('id, rating, comment, created_at')
          .eq('course_id', rawCourse.id)
          .order('created_at', { ascending: false })

        const syllabusResult = await supabase.rpc('course_public_syllabus', {
          p_course_id: rawCourse.id,
        })

        if (!active) return
        if (teacherResult.error || reviewsResult.error || syllabusResult.error) {
          setError('Detail kursus gagal dimuat. Coba lagi.')
          return
        }

        const sections =
          (
            syllabusResult.data as { sections?: Section[] } | null
          )?.sections ?? []
        const lessons = sections.flatMap((section) => section.lessons ?? [])

        const category = getCategory(rawCourse.categories)
        setCourse({
          id: rawCourse.id,
          title: rawCourse.title,
          slug: rawCourse.slug,
          description: rawCourse.description,
          level: rawCourse.level,
          access_type: rawCourse.access_type,
          price: rawCourse.price,
          thumbnailUrl: rawCourse.thumbnail_path
            ? supabase.storage
                .from('course-thumbnails')
                .getPublicUrl(rawCourse.thumbnail_path).data.publicUrl
            : null,
          categoryName: category?.name ?? null,
          teacher: (teacherResult.data as Teacher | null) ?? null,
          sections,
          lessons,
          reviews: (reviewsResult.data ?? []) as Review[],
        })
      } catch {
        if (active) setError('Detail kursus gagal dimuat. Coba lagi.')
      } finally {
        if (active) setLoading(false)
      }
    }

    void load()
    return () => {
      active = false
    }
  }, [slug, reloadKey])

  const courseId = course?.id
  const userId = session?.user.id

  useEffect(() => {
    if (!courseId || authLoading) return

    let active = true
    const load = async () => {
      if (!userId) {
        setAccessSource(null)
        return
      }

      const { data } = await supabase
        .from('enrollments')
        .select('access_source')
        .eq('user_id', userId)
        .eq('course_id', courseId)
        .is('revoked_at', null)
        .maybeSingle()

      if (!active) return
      setAccessSource(
        (data?.access_source as 'lifetime' | 'subscription' | undefined) ??
          null,
      )
    }

    void load()
    return () => {
      active = false
    }
  }, [courseId, userId, authLoading, reloadKey])

  const averageRating = course?.reviews.length
    ? course.reviews.reduce((sum, review) => sum + review.rating, 0) /
      course.reviews.length
    : 0
  const totalDuration =
    course?.lessons.reduce((sum, lesson) => sum + lesson.duration_seconds, 0) ??
    0

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-6xl px-4 py-16">
        <Spinner label="Memuat detail kursus…" />
      </div>
    )
  }

  if (notFound) {
    return <NotFoundPage />
  }

  if (error || !course) {
    return (
      <div className="mx-auto w-full max-w-6xl px-4 py-16">
        <div
          role="alert"
          className="rounded-lg border border-danger/30 bg-danger/5 p-6"
        >
          <p className="text-sm text-danger">
            {error || 'Detail kursus gagal dimuat. Coba lagi.'}
          </p>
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

  const teacherName = course.teacher?.display_name || 'Guru Studiva'
  const loginFrom = `${location.pathname}${location.search}`

  const handleBuy = async () => {
    if (buying || !course) return
    if (!session || !profile) {
      navigate('/masuk', { state: { from: loginFrom } })
      return
    }
    if (profile.role !== 'student') return

    setBuyError('')
    setBuying(true)
    try {
      const { data, error: invokeError } = await supabase.functions.invoke(
        'create-payment',
        { body: { course_id: course.id } },
      )

      if (invokeError) {
        let message = 'Gagal membuat pembayaran. Coba lagi.'
        const context = (
          invokeError as { context?: Response & { status?: number } }
        ).context
        if (context?.status === 401) {
          navigate('/masuk', { state: { from: loginFrom } })
          return
        }
        try {
          const parsed = context
            ? await context.clone().json()
            : (null as { message?: string; error?: string } | null)
          if (parsed?.message) message = parsed.message
          if (parsed?.error === 'already_owned') setAccessSource('lifetime')
        } catch {
          // pakai pesan umum
        }
        setBuyError(message)
        return
      }

      const redirectUrl = (data as { redirect_url?: string } | null)
        ?.redirect_url
      if (!redirectUrl) {
        setBuyError('Gagal membuat pembayaran. Coba lagi.')
        return
      }
      window.location.assign(redirectUrl)
    } catch {
      setBuyError('Tidak dapat terhubung ke server. Coba lagi.')
    } finally {
      setBuying(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:py-10">
      <nav aria-label="Breadcrumb" className="text-sm text-text-muted">
        <Link to="/katalog" className="hover:text-primary-strong">
          Katalog
        </Link>
        <span aria-hidden="true" className="mx-2">
          /
        </span>
        <span className="break-words text-text">{course.title}</span>
      </nav>

      <div className="mt-5 grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <div className="min-w-0 space-y-8">
          <div>
            <div className="relative aspect-video overflow-hidden rounded-xl bg-primary-strong">
              {course.thumbnailUrl ? (
                <img
                  src={course.thumbnailUrl}
                  alt={`Sampul kursus ${course.title}`}
                  width={960}
                  height={540}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div
                  className="flex h-full w-full items-center justify-center bg-gradient-to-br from-primary-strong via-primary to-accent text-white/85"
                  aria-hidden="true"
                >
                  <BookOpen size={56} />
                </div>
              )}
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-2 text-xs">
              {course.categoryName && (
                <span className="rounded-full bg-primary/10 px-2.5 py-0.5 font-medium text-primary-strong">
                  {course.categoryName}
                </span>
              )}
              <Badge>{LEVEL_LABEL[course.level]}</Badge>
              <Badge tone={course.access_type === 'lifetime' ? 'neutral' : 'info'}>
                {course.access_type === 'lifetime'
                  ? 'Akses selamanya'
                  : 'Langganan'}
              </Badge>
            </div>

            <h1 className="mt-3 break-words text-2xl font-semibold leading-tight tracking-tight text-text sm:text-3xl">
              {course.title}
            </h1>

            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-text-muted">
              <span className="inline-flex items-center gap-1.5">
                <GraduationCap size={17} aria-hidden="true" />
                oleh <span className="font-medium text-text">{teacherName}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Star
                  size={16}
                  weight={course.reviews.length > 0 ? 'fill' : 'regular'}
                  className={
                    course.reviews.length > 0 ? 'text-warning' : undefined
                  }
                  aria-hidden="true"
                />
                {course.reviews.length > 0 ? (
                  <>
                    <span className="font-medium text-text">
                      {formatRating(averageRating)}
                    </span>
                    <span>({course.reviews.length} ulasan)</span>
                  </>
                ) : (
                  <span>Belum ada ulasan</span>
                )}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <BookOpen size={16} aria-hidden="true" />
                {course.lessons.length} pelajaran
              </span>
            </div>
          </div>

          <section className="rounded-lg border border-border bg-surface p-5 sm:p-6">
            <h2 className="text-lg font-semibold text-text">Tentang Kursus</h2>
            {course.description ? (
              <p className="mt-3 whitespace-pre-line break-words text-sm leading-relaxed text-text-muted">
                {course.description}
              </p>
            ) : (
              <p className="mt-3 text-sm text-text-muted">
                Deskripsi kursus belum ditambahkan.
              </p>
            )}
          </section>

          <section className="rounded-lg border border-border bg-surface p-5 sm:p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-semibold text-text">Silabus</h2>
              {course.lessons.length > 0 && (
                <p className="text-xs text-text-muted">
                  {course.sections.length} modul · {course.lessons.length}{' '}
                  pelajaran · {formatDuration(totalDuration)}
                </p>
              )}
            </div>

            {course.sections.length === 0 ? (
              <div className="mt-4">
                <EmptyState
                  title="Silabus belum tersedia"
                  description="Guru belum menambahkan modul untuk kursus ini."
                />
              </div>
            ) : (
              <ol className="mt-4 space-y-4">
                {course.sections.map((section, sectionIndex) => {
                  const sectionLessons = section.lessons ?? []
                  return (
                    <li
                      key={section.id}
                      className="rounded-md border border-border"
                    >
                      <div className="border-b border-border bg-canvas/60 px-4 py-3">
                        <p className="text-sm font-semibold text-text">
                          Modul {sectionIndex + 1}: {section.title}
                        </p>
                        {section.description && (
                          <p className="mt-1 whitespace-pre-line break-words text-xs leading-relaxed text-text-muted">
                            {section.description}
                          </p>
                        )}
                      </div>
                      {sectionLessons.length === 0 ? (
                        <p className="px-4 py-3 text-sm text-text-muted">
                          Belum ada pelajaran di modul ini.
                        </p>
                      ) : (
                        <ul className="divide-y divide-border">
                          {sectionLessons.map((lesson, lessonIndex) => (
                            <li
                              key={lesson.id}
                              className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 px-4 py-3"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="break-words text-sm font-medium text-text">
                                  {sectionIndex + 1}.{lessonIndex + 1}{' '}
                                  {lesson.title}
                                </p>
                                {lesson.is_preview && (
                                  <span className="mt-1 inline-flex">
                                    <Badge tone="info">Pratinjau</Badge>
                                  </span>
                                )}
                              </div>
                              <span className="inline-flex shrink-0 items-center gap-1 text-xs text-text-muted">
                                <Clock size={14} aria-hidden="true" />
                                {formatDuration(lesson.duration_seconds)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  )
                })}
              </ol>
            )}
          </section>

          <section className="rounded-lg border border-border bg-surface p-5 sm:p-6">
            <h2 className="text-lg font-semibold text-text">Profil Guru</h2>
            <div className="mt-4 flex items-start gap-4">
              <div
                className="grid size-14 shrink-0 place-items-center rounded-full bg-primary/10 text-lg font-semibold text-primary-strong"
                aria-hidden="true"
              >
                {getInitials(teacherName)}
              </div>
              <div className="min-w-0">
                <p className="break-words font-semibold text-text">
                  {teacherName}
                </p>
                {course.teacher?.expertise && (
                  <p className="mt-0.5 break-words text-sm font-medium text-primary-strong">
                    {course.teacher.expertise}
                  </p>
                )}
                <p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-text-muted">
                  {course.teacher?.bio ||
                    'Guru belum menambahkan deskripsi profil.'}
                </p>
              </div>
            </div>
          </section>

          <section
            id="ulasan"
            className="rounded-lg border border-border bg-surface p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-semibold text-text">Ulasan Siswa</h2>
              {course.reviews.length > 0 && (
                <p className="text-xs text-text-muted">
                  Rata-rata {formatRating(averageRating)} dari{' '}
                  {course.reviews.length} ulasan
                </p>
              )}
            </div>

            {course.reviews.length === 0 ? (
              <div className="mt-4">
                <EmptyState
                  title="Belum ada ulasan"
                  description="Ulasan dari siswa akan tampil di sini setelah dipublikasikan."
                />
              </div>
            ) : (
              <ul className="mt-4 divide-y divide-border">
                {course.reviews.map((review) => (
                  <li key={review.id} className="py-4 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Stars rating={review.rating} />
                        <span className="text-sm font-medium text-text">
                          Siswa
                        </span>
                      </div>
                      <time
                        dateTime={review.created_at}
                        className="text-xs text-text-muted"
                      >
                        {formatDate(review.created_at)}
                      </time>
                    </div>
                    {review.comment && (
                      <p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-text-muted">
                        {review.comment}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="lg:sticky lg:top-6">
          <div className="rounded-lg border border-border bg-surface p-5 shadow-sm">
            {course.access_type === 'lifetime' ? (
              <>
                <p className="text-sm text-text-muted">Akses selamanya</p>
                <p className="mt-1 text-3xl font-semibold tracking-tight text-text">
                  {formatRupiah(course.price ?? 0)}
                </p>
                <p className="mt-1 text-xs text-text-muted">
                  Sekali bayar, akses kursus tanpa batas waktu.
                </p>

                {accessSource === 'lifetime' ? (
                  <div className="mt-5">
                    <p className="flex items-center gap-2 text-sm font-medium text-success">
                      <CheckCircle size={18} aria-hidden="true" />
                      Kursus sudah dimiliki
                    </p>
                    <Link
                      to="/siswa"
                      className="mt-3 inline-flex h-11 w-full items-center justify-center rounded-md border border-border bg-surface px-4 text-sm font-medium text-text transition-colors hover:bg-surface-muted/30"
                    >
                      Ke dasbor siswa
                    </Link>
                  </div>
                ) : (
                  <>
                    {accessSource === 'subscription' && (
                      <p className="mt-4 rounded-md border border-info/30 bg-info/5 p-3 text-xs leading-relaxed text-text">
                        Kamu punya akses lewat langganan. Beli akses ini untuk
                        memilikinya selamanya.
                      </p>
                    )}
                    <Button
                      type="button"
                      className="mt-5 w-full"
                      loading={buying}
                      disabled={
                        authLoading ||
                        (profile !== null && profile.role !== 'student')
                      }
                      onClick={() => void handleBuy()}
                    >
                      Beli kursus
                    </Button>
                    <p className="mt-3 text-center text-xs leading-relaxed text-text-muted">
                      Dengan melanjutkan pembelian, kamu menyetujui{' '}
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
                    {session && profile && profile.role !== 'student' && (
                      <p className="mt-2 text-center text-xs text-text-muted">
                        Pembelian kursus hanya untuk akun siswa.
                      </p>
                    )}
                    {buyError && (
                      <p
                        role="alert"
                        className="mt-3 rounded-md border border-danger/30 bg-danger/5 p-3 text-sm text-danger"
                      >
                        {buyError}
                      </p>
                    )}
                  </>
                )}
              </>
            ) : (
              <>
                <Badge tone="info">Langganan</Badge>
                <p className="mt-3 text-sm leading-relaxed text-text-muted">
                  Kursus ini tersedia melalui paket langganan Studiva. Pilih
                  paket untuk membuka akses ke kursus langganan.
                </p>
                <Link
                  to="/langganan"
                  className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-md bg-primary-strong px-4 text-sm font-medium text-white transition-colors hover:bg-primary"
                >
                  Lihat paket langganan
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </>
            )}

            <ul className="mt-5 space-y-2 border-t border-border pt-4 text-xs text-text-muted">
              <li className="flex items-center gap-2">
                <CheckCircle size={15} aria-hidden="true" />
                Akses materi sesuai status pembayaran
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle size={15} aria-hidden="true" />
                Pembayaran diproses melalui Midtrans
              </li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  )
}
