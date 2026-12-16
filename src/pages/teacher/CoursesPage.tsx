import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Plus } from '@phosphor-icons/react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { formatDate, formatRupiah } from '../../lib/format'
import { statusMeta, statusOrder, type CourseStatus } from '../../lib/course-status'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Spinner } from '../../components/ui/Spinner'

type TeacherCourse = {
  id: string
  title: string
  status: CourseStatus
  access_type: 'lifetime' | 'subscription'
  price: number | null
  updated_at: string
}

const accessLabel: Record<TeacherCourse['access_type'], string> = {
  lifetime: 'Akses selamanya',
  subscription: 'Langganan',
}

export default function TeacherCoursesPage() {
  const { profile } = useAuth()
  const [courses, setCourses] = useState<TeacherCourse[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<'all' | CourseStatus>('all')

  useEffect(() => {
    if (!profile) return
    let active = true

    const load = async () => {
      setLoading(true)
      setError('')
      const { data, error: loadError } = await supabase
        .from('courses')
        .select('id, title, status, access_type, price, updated_at')
        .eq('teacher_id', profile.id)
        .order('updated_at', { ascending: false })

      if (!active) return
      if (loadError) {
        setError('Daftar kursus gagal dimuat. Coba lagi.')
        setLoading(false)
        return
      }

      setCourses((data ?? []) as TeacherCourse[])
      setLoading(false)
    }

    void load()
    return () => {
      active = false
    }
  }, [profile])

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    return courses.filter((course) => {
      const matchesQuery =
        !keyword || course.title.toLowerCase().includes(keyword)
      const matchesStatus = status === 'all' || course.status === status
      return matchesQuery && matchesStatus
    })
  }, [courses, query, status])

  if (loading) {
    return <Spinner label="Memuat kursus…" />
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-text">Kursus Saya</h1>
          <p className="mt-1 text-sm text-text-muted">
            Kelola kursus yang kamu buat.
          </p>
        </div>
        <Link
          to="/guru/kursus/baru"
          className="inline-flex h-11 items-center gap-2 rounded-md bg-primary-strong px-4 text-base font-medium text-white transition-colors hover:bg-primary"
        >
          <Plus size={18} aria-hidden="true" /> Buat kursus
        </Link>
      </div>

      {error ? (
        <div className="space-y-4">
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
          <Button variant="secondary" onClick={() => window.location.reload()}>
            Muat ulang
          </Button>
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
            <label htmlFor="cari-kursus" className="block">
              <span className="mb-1 block text-sm font-medium text-text">
                Cari kursus
              </span>
              <input
                id="cari-kursus"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Judul kursus"
                className="h-11 w-full rounded-md border border-border bg-surface px-3 text-base text-text outline-none transition-colors focus:border-primary-strong"
              />
            </label>
            <label htmlFor="filter-status" className="block">
              <span className="mb-1 block text-sm font-medium text-text">
                Status
              </span>
              <select
                id="filter-status"
                value={status}
                onChange={(event) =>
                  setStatus(event.target.value as 'all' | CourseStatus)
                }
                className="h-11 w-full rounded-md border border-border bg-surface px-3 text-base text-text outline-none transition-colors focus:border-primary-strong"
              >
                <option value="all">Semua status</option>
                {statusOrder.map((value) => (
                  <option key={value} value={value}>
                    {statusMeta[value].label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {courses.length === 0 ? (
            <EmptyState
              title="Belum ada kursus"
              description="Mulai dengan membuat kursus pertamamu."
              action={
                <Link
                  to="/guru/kursus/baru"
                  className="inline-flex h-11 items-center gap-2 rounded-md bg-primary-strong px-4 text-base font-medium text-white transition-colors hover:bg-primary"
                >
                  <Plus size={18} aria-hidden="true" /> Buat kursus
                </Link>
              }
            />
          ) : filtered.length === 0 ? (
            <EmptyState
              title="Tidak ada kursus yang cocok"
              description="Coba ubah kata kunci atau filter status."
            />
          ) : (
            <ul className="space-y-2">
              {filtered.map((course) => (
                <li
                  key={course.id}
                  className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <Link
                      to={`/guru/kursus/${course.id}/edit`}
                      className="block truncate font-medium text-text hover:text-primary-strong"
                    >
                      {course.title}
                    </Link>
                    <p className="mt-1 text-sm text-text-muted">
                      {accessLabel[course.access_type]} ·{' '}
                      {course.price != null
                        ? formatRupiah(course.price)
                        : 'Tanpa harga'}{' '}
                      · diperbarui {formatDate(course.updated_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 sm:shrink-0">
                    <Badge tone={statusMeta[course.status].tone}>
                      {statusMeta[course.status].label}
                    </Badge>
                    <Link
                      to={`/guru/kursus/${course.id}/edit`}
                      className="text-sm font-medium text-primary-strong hover:underline"
                    >
                      Kelola
                    </Link>
                    <Link
                      to={`/guru/kursus/${course.id}/kurikulum`}
                      className="text-sm font-medium text-primary-strong hover:underline"
                    >
                      Materi
                    </Link>
                    <Link
                      to={`/guru/kursus/${course.id}/review`}
                      className="text-sm font-medium text-primary-strong hover:underline"
                    >
                      Review
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  )
}
