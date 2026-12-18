import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  ChalkboardTeacher,
  Compass,
  GraduationCap,
  Star,
} from '@phosphor-icons/react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { formatRupiah } from '../../lib/format'
import { ROLE_HOME } from '../../types/database'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Spinner } from '../../components/ui/Spinner'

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
  published_at: string
  teacher_id: string
  categories: { name: string } | { name: string }[] | null
}

type HomeCourse = {
  id: string
  title: string
  slug: string
  description: string | null
  level: Level
  access_type: AccessType
  price: number | null
  published_at: string
  teacherName: string
  categoryName: string | null
  thumbnailUrl: string | null
  averageRating: number
  reviewCount: number
}

type Category = {
  id: string
  name: string
  slug: string
}

type Plan = {
  id: string
  name: string
  description: string | null
  price: number
  duration_days: number
}

const LEVEL_LABEL: Record<Level, string> = {
  beginner: 'Pemula',
  intermediate: 'Menengah',
  advanced: 'Lanjutan',
}

const STEPS = [
  {
    title: 'Pilih kursus',
    description: 'Temukan kursus sesuai jenjang, kategori, dan minat belajarmu.',
    icon: Compass,
  },
  {
    title: 'Belajar bertahap',
    description: 'Ikuti video, modul, dan kuis yang tersusun rapi.',
    icon: BookOpen,
  },
  {
    title: 'Pantau progres',
    description: 'Lanjutkan materi terakhir dan lihat perkembangan belajarmu.',
    icon: GraduationCap,
  },
]

function getCategoryName(value: RawCourse['categories']): string | null {
  if (!value) return null
  const row = Array.isArray(value) ? value[0] : value
  return row?.name ?? null
}

function formatRating(value: number): string {
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(value)
}

function sortNewest(courses: HomeCourse[]): HomeCourse[] {
  return [...courses].sort(
    (a, b) =>
      new Date(b.published_at).getTime() - new Date(a.published_at).getTime(),
  )
}

function sortFeatured(courses: HomeCourse[]): HomeCourse[] {
  return [...courses].sort(
    (a, b) =>
      b.averageRating - a.averageRating ||
      b.reviewCount - a.reviewCount ||
      new Date(b.published_at).getTime() -
        new Date(a.published_at).getTime(),
  )
}

function CourseCard({
  course,
  featured = false,
}: {
  course: HomeCourse
  featured?: boolean
}) {
  return (
    <li className="group h-full">
      <Link
        to={`/kursus/${course.slug}`}
        className="flex h-full flex-col overflow-hidden rounded-lg border border-border bg-surface transition duration-200 hover:-translate-y-0.5 hover:border-primary/60 hover:shadow-md"
      >
        <div className="relative aspect-[16/10] overflow-hidden bg-primary-strong">
          {course.thumbnailUrl ? (
            <img
              src={course.thumbnailUrl}
              alt={`Sampul kursus ${course.title}`}
              loading="lazy"
              decoding="async"
              width={640}
              height={400}
              className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
            />
          ) : (
            <div
              className="flex h-full w-full items-center justify-center bg-gradient-to-br from-primary-strong via-primary to-accent"
              aria-hidden="true"
            >
              <BookOpen size={44} className="text-white/85" />
            </div>
          )}
          {featured && (
            <span className="absolute left-3 top-3 rounded-full bg-surface/95 px-2.5 py-1 text-xs font-semibold text-primary-strong shadow-sm">
              Unggulan
            </span>
          )}
        </div>
        <div className="flex flex-1 flex-col p-4">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {course.categoryName && (
              <span className="rounded-full bg-primary/10 px-2.5 py-0.5 font-medium text-primary-strong">
                {course.categoryName}
              </span>
            )}
            <span className="text-text-muted">
              {LEVEL_LABEL[course.level]}
            </span>
          </div>
          <h3 className="mt-3 text-base font-semibold leading-snug text-text group-hover:text-primary-strong">
            {course.title}
          </h3>
          <p className="mt-1 text-sm text-text-muted">
            oleh {course.teacherName}
          </p>
          {course.description && (
            <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-text-muted">
              {course.description}
            </p>
          )}
          <div className="mt-4 flex items-center gap-1.5 text-sm text-text-muted">
            <Star
              size={16}
              weight={course.reviewCount > 0 ? 'fill' : 'regular'}
              className={course.reviewCount > 0 ? 'text-warning' : ''}
              aria-hidden="true"
            />
            {course.reviewCount > 0 ? (
              <span>
                <span className="font-medium text-text">
                  {formatRating(course.averageRating)}
                </span>{' '}
                ({course.reviewCount} ulasan)
              </span>
            ) : (
              <span>Belum ada ulasan</span>
            )}
          </div>
          <div className="mt-auto flex items-end justify-between gap-3 border-t border-border pt-4">
            {course.access_type === 'lifetime' ? (
              <div>
                <p className="text-base font-semibold text-text">
                  {formatRupiah(course.price ?? 0)}
                </p>
                <p className="text-xs text-text-muted">Sekali bayar</p>
              </div>
            ) : (
              <div>
                <Badge tone="info">Langganan</Badge>
                <p className="mt-1 text-xs text-text-muted">
                  Ikuti paket langganan
                </p>
              </div>
            )}
            <span className="inline-flex items-center gap-1 text-sm font-medium text-primary-strong">
              Detail <ArrowRight size={15} aria-hidden="true" />
            </span>
          </div>
        </div>
      </Link>
    </li>
  )
}

export default function HomePage() {
  const { profile } = useAuth()
  const [courses, setCourses] = useState<HomeCourse[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [plans, setPlans] = useState<Plan[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let active = true

    const load = async () => {
      setLoading(true)
      setError('')

      try {
        const [coursesResult, categoriesResult, plansResult] =
          await Promise.all([
            supabase
              .from('courses')
              .select(
                'id, title, slug, description, level, access_type, price, thumbnail_path, published_at, teacher_id, categories(name)',
              )
              .eq('status', 'published')
              .order('published_at', { ascending: false }),
            supabase
              .from('categories')
              .select('id, name, slug')
              .eq('is_active', true)
              .order('name'),
            supabase
              .from('plans')
              .select('id, name, description, price, duration_days')
              .eq('is_active', true)
              .order('price', { ascending: true }),
          ])

        if (!active) return
        if (coursesResult.error || categoriesResult.error || plansResult.error) {
          setError('Data beranda gagal dimuat. Coba lagi.')
          return
        }

        const rawCourses = (coursesResult.data ?? []) as RawCourse[]
        const teacherIds = [...new Set(rawCourses.map((c) => c.teacher_id))]
        const courseIds = rawCourses.map((c) => c.id)
        const teacherNames = new Map<string, string>()
        const ratings = new Map<string, { count: number; sum: number }>()

        if (teacherIds.length > 0) {
          const [teachersResult, reviewsResult] = await Promise.all([
            supabase
              .from('teacher_profiles')
              .select('user_id, display_name')
              .in('user_id', teacherIds),
            supabase
              .from('reviews')
              .select('course_id, rating')
              .in('course_id', courseIds)
              .eq('is_visible', true),
          ])

          if (!active) return
          if (teachersResult.error || reviewsResult.error) {
            setError('Data beranda gagal dimuat. Coba lagi.')
            return
          }

          for (const teacher of (teachersResult.data ?? []) as {
            user_id: string
            display_name: string
          }[]) {
            teacherNames.set(teacher.user_id, teacher.display_name)
          }
          for (const review of (reviewsResult.data ?? []) as {
            course_id: string
            rating: number
          }[]) {
            const current = ratings.get(review.course_id) ?? {
              count: 0,
              sum: 0,
            }
            ratings.set(review.course_id, {
              count: current.count + 1,
              sum: current.sum + review.rating,
            })
          }
        }

        const mappedCourses: HomeCourse[] = rawCourses.map((course) => {
          const rating = ratings.get(course.id)
          return {
            id: course.id,
            title: course.title,
            slug: course.slug,
            description: course.description,
            level: course.level,
            access_type: course.access_type,
            price: course.price,
            published_at: course.published_at,
            teacherName:
              teacherNames.get(course.teacher_id) ?? 'Guru Studiva',
            categoryName: getCategoryName(course.categories),
            thumbnailUrl: course.thumbnail_path
              ? supabase.storage
                  .from('course-thumbnails')
                  .getPublicUrl(course.thumbnail_path).data.publicUrl
              : null,
            averageRating: rating ? rating.sum / rating.count : 0,
            reviewCount: rating?.count ?? 0,
          }
        })

        setCourses(mappedCourses)
        setCategories((categoriesResult.data ?? []) as Category[])
        setPlans((plansResult.data ?? []) as Plan[])
      } catch {
        if (active) {
          setError('Data beranda gagal dimuat. Coba lagi.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    void load()
    return () => {
      active = false
    }
  }, [reloadKey])

  const featuredCourses = sortFeatured(courses).slice(0, 3)
  const newestCourses = sortNewest(courses).slice(0, 3)
  const startLink = profile ? ROLE_HOME[profile.role] : '/daftar'
  const startLabel = profile ? 'Buka Dasbor' : 'Daftar gratis'
  const teacherLink = profile?.role === 'teacher' ? '/guru' : '/masuk'
  const teacherLabel =
    profile?.role === 'teacher' ? 'Buka Dasbor Guru' : 'Masuk sebagai Guru'

  return (
    <div>
      <div className="bg-gradient-to-br from-[#2b455d] via-primary-strong to-[#1f3245] text-white">
        <section
          aria-labelledby="hero-heading"
          className="relative overflow-hidden"
        >
          <div
            className="pointer-events-none absolute -right-24 -top-24 size-96 rounded-full bg-accent/20 blur-3xl"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -bottom-32 -left-24 size-80 rounded-full bg-primary/35 blur-3xl"
            aria-hidden="true"
          />
          <div className="relative mx-auto grid w-full max-w-6xl gap-10 px-4 py-14 sm:py-16 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:py-24">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-white">
                <GraduationCap
                  size={15}
                  className="text-accent"
                  aria-hidden="true"
                />{' '}
                Untuk siswa SMP &amp; SMA
              </p>
              <h1
                id="hero-heading"
                className="mt-5 max-w-2xl text-3xl font-semibold leading-tight tracking-tight text-white sm:text-4xl lg:text-5xl"
              >
                Belajar lebih terarah, siap melangkah.
              </h1>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-white/85">
                Studiva menyatukan kursus mandiri dan langganan dalam satu
                tempat: pilih materi sesuai jenjang, ikuti modul dan kuis, lalu
                pantau progres belajarmu.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Link
                  to={startLink}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-surface px-5 text-base font-medium text-primary-strong transition-colors hover:bg-canvas focus-visible:outline-accent"
                >
                  {startLabel}
                  <ArrowRight size={17} aria-hidden="true" />
                </Link>
                <Link
                  to="/katalog"
                  className="inline-flex h-11 items-center justify-center rounded-md border border-white/30 bg-white/5 px-5 text-base font-medium text-white transition-colors hover:bg-white/10 focus-visible:outline-accent"
                >
                  Jelajahi katalog
                </Link>
              </div>
              <p className="mt-4 text-sm text-white/80">
                Sudah punya akun?{' '}
                <Link
                  to="/masuk"
                  className="font-medium text-white underline decoration-accent decoration-2 underline-offset-2 hover:text-accent focus-visible:outline-accent"
                >
                  Masuk di sini
                </Link>
              </p>
            </div>

            <div className="rounded-xl border border-white/15 bg-white/[0.07] p-4 backdrop-blur-sm sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-white">
                  Peta belajar di Studiva
                </h2>
                <span className="rounded-full border border-accent/30 bg-accent/15 px-2.5 py-1 text-xs font-semibold text-white">
                  3 langkah
                </span>
              </div>
              <ol className="mt-4 space-y-3">
                {STEPS.map((step, index) => {
                  const Icon = step.icon
                  return (
                    <li
                      key={step.title}
                      className="flex items-start gap-3 rounded-lg border border-white/10 bg-white/[0.06] p-3"
                    >
                      <span className="grid size-9 shrink-0 place-items-center rounded-md bg-accent/15 text-accent">
                        <Icon size={20} aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white">
                          <span className="mr-1.5 text-accent">
                            {String(index + 1).padStart(2, '0')}
                          </span>
                          {step.title}
                        </p>
                        <p className="mt-0.5 text-sm leading-relaxed text-white/80">
                          {step.description}
                        </p>
                      </div>
                    </li>
                  )
                })}
              </ol>
            </div>
          </div>
        </section>
      </div>

      <div className="mx-auto w-full max-w-6xl space-y-14 px-4 pb-4 pt-12 sm:pt-14">

      <section aria-labelledby="kategori-heading">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2
              id="kategori-heading"
              className="text-xl font-semibold tracking-tight text-text sm:text-2xl"
            >
              Jelajahi kategori
            </h2>
            <p className="mt-1 text-sm text-text-muted">
              Pilih bidang yang ingin kamu pelajari lebih dalam.
            </p>
          </div>
          <Link
            to="/katalog"
            className="inline-flex items-center gap-1 text-sm font-medium text-primary-strong hover:underline"
          >
            Semua kursus <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
        {categories.length === 0 ? (
          <EmptyState
            title="Belum ada kategori aktif"
            description="Kategori akan tampil di sini setelah tersedia."
          />
        ) : (
          <ul className="flex flex-wrap gap-2">
            {categories.map((category) => (
              <li key={category.id}>
                <Link
                  to={`/katalog?kategori=${encodeURIComponent(category.slug)}`}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full border border-border bg-surface px-4 text-sm font-medium text-text transition-colors hover:border-primary/50 hover:bg-primary/5 hover:text-primary-strong"
                >
                  {category.name}
                  <ArrowUpRight size={15} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {loading ? (
        <div className="rounded-lg border border-border bg-surface p-10">
          <Spinner label="Memuat beranda…" className="justify-center" />
        </div>
      ) : error ? (
        <div className="rounded-lg border border-danger/30 bg-surface p-6 text-center">
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
          <Button
            variant="secondary"
            className="mt-4"
            onClick={() => setReloadKey((value) => value + 1)}
          >
            Coba lagi
          </Button>
        </div>
      ) : courses.length === 0 ? (
        <section aria-labelledby="kursus-kosong-heading">
          <h2
            id="kursus-kosong-heading"
            className="text-xl font-semibold tracking-tight text-text sm:text-2xl"
          >
            Kursus pilihan
          </h2>
          <div className="mt-4">
            <EmptyState
              title="Belum ada kursus yang diterbitkan"
              description="Kursus akan tampil di beranda setelah lolos review dan diterbitkan oleh Guru."
            />
          </div>
        </section>
      ) : (
        <>
          <section aria-labelledby="unggulan-heading">
            <div className="mb-4">
              <h2
                id="unggulan-heading"
                className="text-xl font-semibold tracking-tight text-text sm:text-2xl"
              >
                Kursus unggulan
              </h2>
              <p className="mt-1 text-sm text-text-muted">
                Pilihan kursus terbaik untuk memulai atau melanjutkan belajar.
              </p>
            </div>
            <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {featuredCourses.map((course) => (
                <CourseCard key={course.id} course={course} featured />
              ))}
            </ul>
          </section>

          <section aria-labelledby="terbaru-heading">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2
                  id="terbaru-heading"
                  className="text-xl font-semibold tracking-tight text-text sm:text-2xl"
                >
                  Kursus terbaru
                </h2>
                <p className="mt-1 text-sm text-text-muted">
                  Materi baru yang baru saja diterbitkan.
                </p>
              </div>
              <Link
                to="/katalog"
                className="inline-flex items-center gap-1 text-sm font-medium text-primary-strong hover:underline"
              >
                Lihat katalog <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
            <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {newestCourses.map((course) => (
                <CourseCard key={course.id} course={course} />
              ))}
            </ul>
          </section>
        </>
      )}

      <section
        aria-labelledby="paket-heading"
        className="rounded-xl border border-border bg-surface p-6 sm:p-8"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2
              id="paket-heading"
              className="text-xl font-semibold tracking-tight text-text sm:text-2xl"
            >
              Paket langganan
            </h2>
            <p className="mt-1 text-sm text-text-muted">
              Buka akses kursus langganan sesuai durasi yang kamu pilih.
            </p>
          </div>
          <Link
            to="/langganan"
            className="inline-flex items-center gap-1 text-sm font-medium text-primary-strong hover:underline"
          >
            Lihat semua paket <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
        {loading ? (
          <Spinner label="Memuat paket…" className="mt-6" />
        ) : error ? null : plans.length === 0 ? (
          <div className="mt-5">
            <EmptyState
              title="Belum ada paket langganan aktif"
              description="Paket yang tersedia akan tampil di sini."
            />
          </div>
        ) : (
          <ul className="mt-5 grid gap-4 md:grid-cols-2">
            {plans.slice(0, 4).map((plan) => (
              <li
                key={plan.id}
                className="flex flex-col rounded-lg border border-border bg-canvas p-5"
              >
                <p className="text-sm font-semibold text-primary-strong">
                  {plan.name}
                </p>
                <div className="mt-2 flex flex-wrap items-baseline gap-1.5">
                  <p className="text-2xl font-semibold tracking-tight text-text">
                    {formatRupiah(plan.price)}
                  </p>
                  <span className="text-sm text-text-muted">
                    / {plan.duration_days} hari
                  </span>
                </div>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-text-muted">
                  {plan.description ||
                    `Akses semua kursus langganan selama ${plan.duration_days} hari.`}
                </p>
                <Link
                  to="/langganan"
                  className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-primary-strong hover:underline"
                >
                  Pilih paket <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section
        aria-labelledby="guru-heading"
        className="relative overflow-hidden rounded-xl bg-primary-strong px-6 py-8 text-white sm:px-10 sm:py-10"
      >
        <div
          className="pointer-events-none absolute -bottom-20 -right-16 size-64 rounded-full bg-accent/20 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-accent">
              <ChalkboardTeacher size={16} aria-hidden="true" /> Untuk Guru
            </p>
            <h2
              id="guru-heading"
              className="mt-2 text-2xl font-semibold tracking-tight"
            >
              Bagikan keahlianmu di Studiva.
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-white/80">
              Susun kursus, modul, video, dan kuis untuk siswa SMP dan SMA.
              Akun Guru dikelola oleh Admin Studiva; jika kamu sudah memiliki
              akses, masuk ke dasbor Guru untuk mulai mengajar.
            </p>
          </div>
          <Link
            to={teacherLink}
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-md bg-surface px-5 text-base font-medium text-primary-strong transition-colors hover:bg-canvas"
          >
            {teacherLabel}
            <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </div>
      </section>
      </div>
    </div>
  )
}
