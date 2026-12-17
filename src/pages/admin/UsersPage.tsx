import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { formatDate } from '../../lib/format'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Spinner } from '../../components/ui/Spinner'
import type { Role } from '../../types/database'

type AdminUser = {
  id: string
  full_name: string | null
  role: Role
  is_active: boolean
  created_at: string
}

const roleLabel: Record<Role, string> = {
  student: 'Siswa',
  teacher: 'Guru',
  admin: 'Admin',
}

const filterRoles: Role[] = ['student', 'teacher']
const pageSize = 10

export default function AdminUsersPage() {
  const { profile } = useAuth()
  const [users, setUsers] = useState<AdminUser[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [role, setRole] = useState<'all' | Role>('all')
  const [status, setStatus] = useState<'all' | 'active' | 'inactive'>('all')
  const [page, setPage] = useState(1)

  useEffect(() => {
    if (!profile) return
    let active = true

    const load = async () => {
      setLoading(true)
      setError('')
      const { data, error: loadError } = await supabase
        .from('profiles')
        .select('id, full_name, role, is_active, created_at')
        .neq('role', 'admin')
        .order('created_at', { ascending: false })

      if (!active) return
      if (loadError) {
        setError('Daftar pengguna gagal dimuat. Coba lagi.')
        setLoading(false)
        return
      }

      setUsers((data ?? []) as AdminUser[])
      setLoading(false)
    }

    void load()
    return () => {
      active = false
    }
  }, [profile])

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    return users.filter((user) => {
      const matchesQuery =
        !keyword || (user.full_name ?? '').toLowerCase().includes(keyword)
      const matchesRole = role === 'all' || user.role === role
      const matchesStatus =
        status === 'all' ||
        (status === 'active' ? user.is_active : !user.is_active)
      return matchesQuery && matchesRole && matchesStatus
    })
  }, [users, query, role, status])

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const visible = filtered.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  )

  const setActiveFor = async (user: AdminUser, nextActive: boolean) => {
    setActionError('')
    setBusyId(user.id)
    const { error: rpcError } = await supabase.rpc('admin_set_active', {
      p_user_id: user.id,
      p_active: nextActive,
    })
    setBusyId(null)
    if (rpcError) {
      setActionError(rpcError.message || 'Status gagal diubah. Coba lagi.')
      return
    }
    setUsers((items) =>
      items.map((item) =>
        item.id === user.id ? { ...item, is_active: nextActive } : item,
      ),
    )
  }

  if (loading) {
    return <Spinner label="Memuat pengguna…" />
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-text">Manajemen Pengguna</h1>
        <p className="mt-1 text-sm text-text-muted">
          Cari akun, atur role, dan aktifkan atau nonaktifkan akses.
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
            <label htmlFor="cari-pengguna" className="block">
              <span className="mb-1 block text-sm font-medium text-text">
                Cari nama
              </span>
              <input
                id="cari-pengguna"
                type="search"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value)
                  setPage(1)
                }}
                placeholder="Nama pengguna"
                className="h-11 w-full rounded-md border border-border bg-surface px-3 text-base text-text outline-none transition-colors focus:border-primary-strong"
              />
            </label>
            <label htmlFor="filter-role" className="block">
              <span className="mb-1 block text-sm font-medium text-text">
                Role
              </span>
              <select
                id="filter-role"
                value={role}
                onChange={(event) => {
                  setRole(event.target.value as 'all' | Role)
                  setPage(1)
                }}
                className="h-11 w-full rounded-md border border-border bg-surface px-3 text-base text-text outline-none transition-colors focus:border-primary-strong"
              >
                <option value="all">Semua role</option>
                {filterRoles.map((value) => (
                  <option key={value} value={value}>
                    {roleLabel[value]}
                  </option>
                ))}
              </select>
            </label>
            <label htmlFor="filter-status-akun" className="block">
              <span className="mb-1 block text-sm font-medium text-text">
                Status
              </span>
              <select
                id="filter-status-akun"
                value={status}
                onChange={(event) => {
                  setStatus(event.target.value as 'all' | 'active' | 'inactive')
                  setPage(1)
                }}
                className="h-11 w-full rounded-md border border-border bg-surface px-3 text-base text-text outline-none transition-colors focus:border-primary-strong"
              >
                <option value="all">Semua status</option>
                <option value="active">Aktif</option>
                <option value="inactive">Nonaktif</option>
              </select>
            </label>
          </div>

          {actionError && (
            <p role="alert" className="text-sm text-danger">
              {actionError}
            </p>
          )}

          {filtered.length === 0 ? (
            <EmptyState
              title="Tidak ada pengguna yang cocok"
              description="Coba ubah kata kunci atau filter."
            />
          ) : (
            <ul className="space-y-2">
              {visible.map((user) => {
                const busy = busyId === user.id
                return (
                  <li
                    key={user.id}
                    className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 lg:flex-row lg:items-center lg:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-text">
                        <Link
                          to={`/admin/pengguna/${user.id}`}
                          className="hover:text-primary-strong"
                        >
                          {user.full_name ?? 'Tanpa nama'}
                        </Link>
                      </p>
                      <p className="mt-1 text-sm text-text-muted">
                        Bergabung {formatDate(user.created_at)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <Badge tone={user.is_active ? 'success' : 'neutral'}>
                        {user.is_active ? 'Aktif' : 'Nonaktif'}
                      </Badge>
                      <Badge tone="neutral">{roleLabel[user.role]}</Badge>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={busy}
                        onClick={() => void setActiveFor(user, !user.is_active)}
                      >
                        {busy
                          ? 'Menyimpan…'
                          : user.is_active
                            ? 'Nonaktifkan'
                            : 'Aktifkan'}
                      </Button>
                    </div>
                  </li>
                )
              })}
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
