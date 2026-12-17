import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { supabase } from '../../lib/supabase'
import { formatDate } from '../../lib/format'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Spinner } from '../../components/ui/Spinner'

type QueueRow = {
  id: string
  title: string
  updated_at: string
  category_id: string | null
  teacher_id: string
  categories: { name: string } | null
  profiles: { full_name: string | null } | null
}

const pageSize = 10

export default function AdminReviewQueuePage() {
  const [rows, setRows] = useState<QueueRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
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
          'id, title, updated_at, category_id, teacher_id, categories(name), profiles(full_name)',
        )
        .eq('status', 'pending_review')
        .order('updated_at', { ascending: true })

      if (!active) return
      if (loadError) {
        setError('Antrean review gagal dimuat. Coba lagi.')
        setLoading(false)
        return
      }

      setRows((data ?? []) as unknown as QueueRow[])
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

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    return rows.filter((row) => {
      const matchesQuery =
        !keyword || row.title.toLowerCase().includes(keyword)
      const matchesCategory =
        categoryId === 'all' || row.category_id === categoryId
      const matchesTeacher = teacherId === 'all' || row.teacher_id === teacherId
      return matchesQuery && matchesCategory && matchesTeacher
    })
  }, [rows, query, categoryId, teacherId])

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const visible = filtered.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  )

  if (loading) {
    return <Spinner label="Memuat antrean review…" />
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-text">
          Antrean Review Kursus
        </h1>
        <p className="mt-1 text-sm text-text-muted">
          {rows.length} kursus menunggu review.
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
          <div className="grid gap-3 sm:grid-cols-[1fr_11rem_11rem]">
            <label htmlFor="cari-antrean" className="block">
              <span className="mb-1 block text-sm font-medium text-text">
                Cari judul
              </span>
              <input
                id="cari-antrean"
                type="search"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value)
                  setPage(1)
                }}
                placeholder="Judul kursus"
                className="h-11 w-full rounded-md border border-border bg-surface px-3 text-base text-text outline-none transition-colors focus:border-primary-strong"
              />
            </label>
            <label htmlFor="filter-kategori" className="block">
              <span className="mb-1 block text-sm font-medium text-text">
                Kategori
              </span>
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
              <span className="mb-1 block text-sm font-medium text-text">
                Guru
              </span>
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
              title="Antrean kosong"
              description="Belum ada kursus yang menunggu review."
            />
          ) : filtered.length === 0 ? (
            <EmptyState
              title="Tidak ada kursus yang cocok"
              description="Coba ubah kata kunci atau filter."
            />
          ) : (
            <ul className="space-y-2">
              {visible.map((row) => (
                <li
                  key={row.id}
                  className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-text">
                      {row.title}
                    </p>
                    <p className="mt-1 text-sm text-text-muted">
                      {row.profiles?.full_name ?? 'Tanpa nama'} ·{' '}
                      {row.categories?.name ?? 'Tanpa kategori'} · diajukan{' '}
                      {formatDate(row.updated_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 sm:shrink-0">
                    <Badge tone="warning">Menunggu review</Badge>
                    <Link
                      to={`/admin/review/${row.id}`}
                      className="text-sm font-medium text-primary-strong hover:underline"
                    >
                      Review
                    </Link>
                  </div>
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
