import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import {
  ArrowRight,
  BookOpen,
  MagnifyingGlass,
  Star,
} from '@phosphor-icons/react'
import { supabase } from '../../lib/supabase'
import { formatRupiah } from '../../lib/format'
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
  teacher_id: string
  categories:
    | { name: string; slug: string }
    | { name: string; slug: string }[]
    | null
}

type CatalogCourse = {
  id: string
  title: string
  slug: string
  description: string | null
  level: Level
  access_type: AccessType
  price: number | null
  teacherName: string
  categoryName: string | null
  categorySlug: string | null
  thumbnailUrl: string | null
  averageRating: number
  reviewCount: number
}

type Category = {
  id: string
  name: string
  slug: string
}

const PAGE_SIZE = 6

const LEVEL_LABEL: Record<Level, string> = {
  beginner: 'Pemula',
  intermediate: 'Menengah',
  advanced: 'Lanjutan',
}

const LEVEL_OPTIONS: { value: Level; label: string }[] = [
  { value: 'beginner', label: 'Pemula' },
  { value: 'intermediate', label: 'Menengah' },
  { value: 'advanced', label: 'Lanjutan' },
]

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

function CatalogCourseCard({ course }: { course: CatalogCourse }) {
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
          <h3 className="mt-3 break-words text-base font-semibold leading-snug text-text group-hover:text-primary-strong">
            {course.title}
          </h3>
          <p className="mt-1 text-sm text-text-muted">
            oleh {course.teacherName}
          </p>
          {course.description && (
            <p className="mt-2 line-clamp-2 break-words text-sm leading-relaxed text-text-muted">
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

export default function CatalogPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [courses, setCourses] = useState<CatalogCourse[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  const query = searchParams.get('q') ?? ''
  const searchRef = useRef<HTMLInputElement>(null)
  const categorySlug = searchParams.get('kategori') ?? ''
  const levelParam = searchParams.get('level') ?? ''
  const level: Level | '' =
    levelParam === 'beginner' ||
    levelParam === 'intermediate' ||
    levelParam === 'advanced'
      ? levelParam
      : ''
  const pageParam = searchParams.get('page')
  const pageNumber = Number(pageParam)
  const requestedPage =
    pageParam && Number.isInteger(pageNumber) && pageNumber > 0
      ? pageNumber
      : 1

  useEffect(() => {
    let active = true

    const load = async () => {
      setLoading(true)
      setError('')

      try {
        const [coursesResult, categoriesResult] = await Promise.all([
          supabase
            .from('courses')
            .select(
              'id, title, slug, description, level, access_type, price, thumbnail_path, teacher_id, categories(name, slug)',
            )
            .eq('status', 'published')
            .order('published_at', { ascending: false })
            .order('id', { ascending: true }),
          supabase
            .from('categories')
            .select('id, name, slug')
            .eq('is_active', true)
            .order('name', { ascending: true }),
        ])

        if (!active) return
        if (coursesResult.error || categoriesResult.error) {
          setError('Katalog kursus gagal dimuat. Coba lagi.')
          return
        }

        const rawCourses = (coursesResult.data ?? []) as RawCourse[]
        const teacherIds = [...new Set(rawCourses.map((course) => course.teacher_id))]
        const courseIds = rawCourses.map((course) => course.id)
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
            setError('Katalog kursus gagal dimuat. Coba lagi.')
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

        const mappedCourses: CatalogCourse[] = rawCourses.map((course) => {
          const rating = ratings.get(course.id)
          const category = getCategory(course.categories)
          return {
            id: course.id,
            title: course.title,
            slug: course.slug,
            description: course.description,
            level: course.level,
            access_type: course.access_type,
            price: course.price,
            teacherName:
              teacherNames.get(course.teacher_id) ?? 'Guru Studiva',
            categoryName: category?.name ?? null,
            categorySlug: category?.slug ?? null,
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
      } catch {
        if (active) {
          setError('Katalog kursus gagal dimuat. Coba lagi.')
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

  const filteredCourses = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    return courses.filter((course) => {
      const matchesQuery =
        !keyword ||
        course.title.toLowerCase().includes(keyword) ||
        (course.description ?? '').toLowerCase().includes(keyword)
      const matchesCategory =
        !categorySlug || course.categorySlug === categorySlug
      const matchesLevel = !level || course.level === level
      return matchesQuery && matchesCategory && matchesLevel
    })
  }, [courses, query, categorySlug, level])

  const pageCount = Math.max(
    1,
    Math.ceil(filteredCourses.length / PAGE_SIZE),
  )
  const currentPage = Math.min(requestedPage, pageCount)
  const startIndex = (currentPage - 1) * PAGE_SIZE
  const visibleCourses = filteredCourses.slice(
    startIndex,
    startIndex + PAGE_SIZE,
  )
  const hasActiveFilters =
    query.trim() !== '' || categorySlug !== '' || level !== ''

  useEffect(() => {
    if (loading || error) return
    if (requestedPage === currentPage) return
    const next = new URLSearchParams(searchParams)
    if (currentPage <= 1) next.delete('page')
    else next.set('page', String(currentPage))
    setSearchParams(next, { replace: true })
  }, [
    loading,
    error,
    requestedPage,
    currentPage,
    searchParams,
    setSearchParams,
  ])

  useEffect(() => {
    const input = searchRef.current
    if (
      input &&
      document.activeElement !== input &&
      input.value !== query
    ) {
      input.value = query
    }
  }, [query])

  const updateParams = (updates: Record<string, string | null>) => {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current)
        for (const [key, value] of Object.entries(updates)) {
          if (value === null || value === '') next.delete(key)
          else next.set(key, value)
        }
        return next
      },
      { replace: true },
    )
  }

  const resetFilters = () => {
    if (searchRef.current) searchRef.current.value = ''
    setSearchParams(new URLSearchParams(), { replace: true })
  }

  const goToPage = (page: number) => {
    updateParams({ page: page <= 1 ? null : String(page) })
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-16 pt-10 sm:pt-12">
      <section aria-labelledby="katalog-heading">
        <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-primary-strong">
          <span className="h-px w-7 bg-primary-strong" aria-hidden="true" />
          Jelajahi Studiva
        </p>
        <h1
          id="katalog-heading"
          className="mt-3 text-3xl font-bold tracking-tight text-primary-strong sm:text-4xl"
        >
          Katalog Kursus
        </h1>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-text-muted">
          Temukan kursus terstruktur untuk siswa SMP dan SMA, lalu saring
          berdasarkan kategori dan tingkat kesulitan.
        </p>
      </section>

      <form
        aria-label="Filter katalog"
        className="mt-8 rounded-xl border border-border bg-surface p-4 sm:p-6"
        onSubmit={(event) => event.preventDefault()}
      >
        <div className="grid gap-4 md:grid-cols-[1.6fr_1fr_1fr]">
          <label htmlFor="cari-kursus" className="block">
            <span className="mb-1 block text-sm font-medium text-text">
              Cari kursus
            </span>
            <span className="relative block">
              <MagnifyingGlass
                size={18}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-muted"
                aria-hidden="true"
              />
              <input
                ref={searchRef}
                id="cari-kursus"
                type="search"
                defaultValue={query}
                onChange={(event) =>
                  updateParams({ q: event.target.value, page: null })
                }
                placeholder="Judul atau kata kunci"
                autoComplete="off"
                className="h-11 w-full rounded-md border border-border bg-surface pl-10 pr-3 text-base text-text outline-none transition-colors focus:border-primary-strong"
              />
            </span>
          </label>

          <label htmlFor="filter-kategori" className="block">
            <span className="mb-1 block text-sm font-medium text-text">
              Kategori
            </span>
            <select
              id="filter-kategori"
              value={categorySlug}
              onChange={(event) =>
                updateParams({
                  kategori: event.target.value,
                  page: null,
                })
              }
              className="h-11 w-full rounded-md border border-border bg-surface px-3 text-base text-text outline-none transition-colors focus:border-primary-strong"
            >
              <option value="">Semua kategori</option>
              {categories.map((category) => (
                <option key={category.id} value={category.slug}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>

          <label htmlFor="filter-level" className="block">
            <span className="mb-1 block text-sm font-medium text-text">
              Level
            </span>
            <select
              id="filter-level"
              value={level}
              onChange={(event) =>
                updateParams({ level: event.target.value, page: null })
              }
              className="h-11 w-full rounded-md border border-border bg-surface px-3 text-base text-text outline-none transition-colors focus:border-primary-strong"
            >
              <option value="">Semua level</option>
              {LEVEL_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </form>

      {loading ? (
        <div className="mt-8 rounded-lg border border-border bg-surface p-10">
          <Spinner label="Memuat katalog kursus…" className="justify-center" />
        </div>
      ) : error ? (
        <div className="mt-8 rounded-lg border border-danger/30 bg-surface p-6 text-center">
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
      ) : (
        <section aria-labelledby="hasil-katalog-heading" className="mt-8">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2
                id="hasil-katalog-heading"
                className="text-xl font-semibold tracking-tight text-text sm:text-2xl"
              >
                Daftar kursus
              </h2>
              <p
                aria-live="polite"
                className="mt-1 text-sm text-text-muted"
              >
                {filteredCourses.length === 0
                  ? '0 kursus ditemukan'
                  : `Menampilkan ${startIndex + 1}–${startIndex + visibleCourses.length} dari ${filteredCourses.length} kursus`}
              </p>
            </div>
            {hasActiveFilters && (
              <Button variant="ghost" size="sm" onClick={resetFilters}>
                Reset filter
              </Button>
            )}
          </div>

          {courses.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                title="Belum ada kursus yang diterbitkan"
                description="Kursus akan tampil di katalog setelah lolos review dan diterbitkan oleh Guru."
              />
            </div>
          ) : filteredCourses.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                title="Tidak ada kursus yang cocok"
                description="Coba ubah kata kunci, kategori, atau level yang dipilih."
                action={
                  hasActiveFilters ? (
                    <Button variant="secondary" onClick={resetFilters}>
                      Reset filter
                    </Button>
                  ) : undefined
                }
              />
            </div>
          ) : (
            <>
              <ul className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {visibleCourses.map((course) => (
                  <CatalogCourseCard key={course.id} course={course} />
                ))}
              </ul>

              {pageCount > 1 && (
                <nav
                  aria-label="Pagination katalog"
                  className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5"
                >
                  <p className="text-sm text-text-muted">
                    Halaman {currentPage} dari {pageCount}
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="secondary"
                      disabled={currentPage <= 1}
                      onClick={() => goToPage(currentPage - 1)}
                    >
                      Sebelumnya
                    </Button>
                    <Button
                      variant="secondary"
                      disabled={currentPage >= pageCount}
                      onClick={() => goToPage(currentPage + 1)}
                    >
                      Berikutnya
                    </Button>
                  </div>
                </nav>
              )}
            </>
          )}
        </section>
      )}
    </div>
  )
}
