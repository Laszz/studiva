import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { supabase } from '../../lib/supabase'
import { formatRupiah } from '../../lib/format'
import { statusMeta, statusOrder, type CourseStatus } from '../../lib/course-status'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Spinner } from '../../components/ui/Spinner'

type CourseRow = {
  id: string
  title: string
  status: CourseStatus
  access_type: 'lifetime' | 'subscription'
  price: number | null
  updated_at: string
  category_id: string | null
  teacher_id: string
  categories: { name: string } | null
  profiles: { full_name: string | null } | null
}

const pageSize = 10

const accessLabel: Record<CourseRow['access_type'], string> = {
  lifetime: 'Lifetime',
  subscription: 'Langganan',
}

export default function AdminCoursesPage() {
  const [rows, setRows] = useState<CourseRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('all')
  const [access, setAccess] = useState('all')
  const [categoryId, setCategoryId] = useState('all')
  const [teacherId, setTeacherId] = useState('all')
  const [page, setPage] = useState(1)

  useEffect(() => {
    let active = true

    const load = async () => {
      setLoading(true)
      setError('')
      const { data, error: loadError } = await supabase
        .from('courses')
        .select(
          'id, title, status, access_type, price, updated_at, category_id, teacher_id, categories(name), profiles(full_name)',
        )
        .order('updated_at', { ascending: false })

      if (!active) return
      if (loadError) {
        setError('Kursus gagal dimuat. Coba lagi.')
        setLoading(false)
        return
      }

      setRows((data ?? []) as unknown as CourseRow[])
      setLoading(false)
    }

    void load()
    return () => {
      active = false
    }
  }, [])

  const categories = useMemo(() => {
    const map = new Map<string, string>()
    for (const row of rows) {
      if (row.category_id) {
        map.set(row.category_id, row.categories?.name ?? 'Tanpa nama')
      }
    }
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]))
  }, [rows])

  const teachers = useMemo(() => {
    const map = new Map<string, string>()
    for (const row of rows) {
      map.set(row.teacher_id, row.profiles?.full_name ?? 'Tanpa nama')
    }
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]))
  }, [rows])

  const filtered = useMemo(
    () =>
      rows.filter((row) => {
        const matchesStatus = status === 'all' || row.status === status
        const matchesAccess = access === 'all' || row.access_type === access
        const matchesCategory =
          categoryId === 'all' || row.category_id === categoryId
        const matchesTeacher = teacherId === 'all' || row.teacher_id === teacherId
        return matchesStatus && matchesAccess && matchesCategory && matchesTeacher
      }),
    [rows, status, access, categoryId, teacherId],
  )

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const visible = filtered.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  )

  if (loading) {
    return <Spinner label="Memuat semua kursus…" />
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-text">Semua Kursus</h1>
        <p className="mt-1 text-sm text-text-muted">
          {rows.length} kursus di platform.
        </p>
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
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label htmlFor="filter-status" className="block">
              <span className="mb-1 block text-sm font-medium text-text">Status</span>
              <select
                id="filter-status"
                value={status}
                onChange={(event) => {
                  setStatus(event.target.value)
                  setPage(1)
                }}
                className="h-11 w-full rounded-md border border-border bg-surface px-3 text-base text-text outline-none transition-colors focus:border-primary-strong"
              >
                <option value="all">Semua status</option>
                {statusOrder.map((item) => (
                  <option key={item} value={item}>
                    {statusMeta[item].label}
                  </option>
                ))}
              </select>
            </label>
            <label htmlFor="filter-akses" className="block">
              <span className="mb-1 block text-sm font-medium text-text">Tipe akses</span>
              <select
                id="filter-akses"
                value={access}
                onChange={(event) => {
                  setAccess(event.target.value)
                  setPage(1)
                }}
                className="h-11 w-full rounded-md border border-border bg-surface px-3 text-base text-text outline-none transition-colors focus:border-primary-strong"
              >
                <option value="all">Semua tipe</option>
                <option value="lifetime">Lifetime</option>
                <option value="subscription">Langganan</option>
              </select>
            </label>
            <label htmlFor="filter-kategori" className="block">
              <span className="mb-1 block text-sm font-medium text-text">Kategori</span>
              <select
                id="filter-kategori"
                value={categoryId}
                onChange={(event) => {
                  setCategoryId(event.target.value)
                  setPage(1)
                }}
                className="h-11 w-full rounded-md border border-border bg-surface px-3 text-base text-text outline-none transition-colors focus:border-primary-strong"
              >
                <option value="all">Semua kategori</option>
                {categories.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label htmlFor="filter-guru" className="block">
              <span className="mb-1 block text-sm font-medium text-text">Guru</span>
              <select
                id="filter-guru"
                value={teacherId}
                onChange={(event) => {
                  setTeacherId(event.target.value)
                  setPage(1)
                }}
                className="h-11 w-full rounded-md border border-border bg-surface px-3 text-base text-text outline-none transition-colors focus:border-primary-strong"
              >
                <option value="all">Semua guru</option>
                {teachers.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {rows.length === 0 ? (
            <EmptyState
              title="Belum ada kursus"
              description="Kursus yang dibuat Guru akan tampil di sini."
            />
          ) : filtered.length === 0 ? (
            <EmptyState
              title="Tidak ada kursus yang cocok"
              description="Coba ubah filter."
            />
          ) : (
            <ul className="space-y-2">
              {visible.map((row) => (
                <li
                  key={row.id}
                  className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <Link
                      to={`/admin/kursus/${row.id}`}
                      className="block truncate font-medium text-primary-strong hover:underline"
                    >
                      {row.title}
                    </Link>
                    <p className="mt-1 text-sm text-text-muted">
                      {row.profiles?.full_name ?? 'Tanpa nama'} ·{' '}
                      {row.categories?.name ?? 'Tanpa kategori'} ·{' '}
                      {accessLabel[row.access_type]}
                      {row.access_type === 'lifetime' &&
                        ` · ${formatRupiah(row.price ?? 0)}`}
                    </p>
                  </div>
                  <Badge tone={statusMeta[row.status].tone}>
                    {statusMeta[row.status].label}
                  </Badge>
                </li>
              ))}
            </ul>
          )}

          {filtered.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-text-muted">
              <p>
                Menampilkan {(currentPage - 1) * pageSize + 1}–
                {Math.min(currentPage * pageSize, filtered.length)} dari{' '}
                {filtered.length}
              </p>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={currentPage <= 1}
                  onClick={() => setPage(currentPage - 1)}
                >
                  Sebelumnya
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={currentPage >= pageCount}
                  onClick={() => setPage(currentPage + 1)}
                >
                  Berikutnya
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
