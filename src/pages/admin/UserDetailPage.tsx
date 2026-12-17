import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { supabase } from '../../lib/supabase'
import { formatDate } from '../../lib/format'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Spinner } from '../../components/ui/Spinner'
import type { Role } from '../../types/database'

type AdminUserDetail = {
  id: string
  full_name: string | null
  email: string | null
  role: Exclude<Role, 'admin'>
  is_active: boolean
  created_at: string
  courses_total: number
  courses_published: number
  students_total: number
  enrollments_total: number
  orders_total: number
  orders_paid: number
  certificates_total: number
}

const roleLabel: Record<Role, string> = {
  student: 'Siswa',
  teacher: 'Guru',
  admin: 'Admin',
}

function StatCard({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border border-border bg-surface p-4">
      <dt className="text-sm text-text-muted">{label}</dt>
      <dd className="mt-1 text-2xl font-semibold text-text">{value}</dd>
    </div>
  )
}

export default function AdminUserDetailPage() {
  const { id } = useParams()
  const [user, setUser] = useState<AdminUserDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState(false)

  useEffect(() => {
    if (!id) return
    let active = true

    const load = async () => {
      setLoading(true)
      setError('')
      const { data, error: loadError } = await supabase
        .rpc('admin_user_detail', { p_user_id: id })
        .single()

      if (!active) return
      if (loadError) {
        setError(
          loadError.message === 'Pengguna tidak ditemukan'
            ? 'Pengguna tidak ditemukan.'
            : 'Detail pengguna gagal dimuat. Coba lagi.',
        )
        setLoading(false)
        return
      }

      setUser(data as AdminUserDetail)
      setLoading(false)
    }

    void load()
    return () => {
      active = false
    }
  }, [id])

  const applyActive = async (nextActive: boolean) => {
    if (!user) return
    setActionError('')
    setBusy(true)
    const { error: rpcError } = await supabase.rpc('admin_set_active', {
      p_user_id: user.id,
      p_active: nextActive,
    })
    setBusy(false)
    setConfirming(false)
    if (rpcError) {
      setActionError(rpcError.message || 'Status gagal diubah. Coba lagi.')
      return
    }
    setUser({ ...user, is_active: nextActive })
  }

  if (loading) {
    return <Spinner label="Memuat detail pengguna…" />
  }

  if (error || !user) {
    return (
      <div className="space-y-4">
        <Link
          to="/admin/pengguna"
          className="text-sm font-medium text-primary-strong hover:underline"
        >
          ← Kembali ke daftar pengguna
        </Link>
        <p role="alert" className="text-sm text-danger">
          {error || 'Pengguna tidak ditemukan.'}
        </p>
        {!error?.startsWith('Pengguna tidak ditemukan') && (
          <Button variant="secondary" onClick={() => window.location.reload()}>
            Muat ulang
          </Button>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/admin/pengguna"
          className="text-sm font-medium text-primary-strong hover:underline"
        >
          ← Kembali ke daftar pengguna
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold text-text">
            {user.full_name ?? 'Tanpa nama'}
          </h1>
          <Badge tone={user.role === 'teacher' ? 'info' : 'neutral'}>
            {roleLabel[user.role]}
          </Badge>
          <Badge tone={user.is_active ? 'success' : 'neutral'}>
            {user.is_active ? 'Aktif' : 'Nonaktif'}
          </Badge>
        </div>
        <p className="mt-1 text-sm text-text-muted">
          {user.email ?? 'Email tidak tersedia'} · Bergabung{' '}
          {formatDate(user.created_at)}
        </p>
      </div>

      <section aria-labelledby="aktivitas-pengguna" className="space-y-3">
        <h2 id="aktivitas-pengguna" className="text-sm font-medium text-text">
          Ringkasan aktivitas
        </h2>
        {user.role === 'teacher' ? (
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Total kursus" value={user.courses_total} />
            <StatCard label="Kursus terbit" value={user.courses_published} />
            <StatCard label="Total peserta" value={user.students_total} />
          </dl>
        ) : (
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Kelas diikuti" value={user.enrollments_total} />
            <StatCard label="Total pesanan" value={user.orders_total} />
            <StatCard label="Pesanan lunas" value={user.orders_paid} />
            <StatCard label="Sertifikat" value={user.certificates_total} />
          </dl>
        )}
      </section>

      <section
        aria-labelledby="aksi-pengguna"
        className="space-y-3 rounded-lg border border-border bg-surface p-4"
      >
        <h2 id="aksi-pengguna" className="text-sm font-medium text-text">
          Aksi akun
        </h2>
        {actionError && (
          <p role="alert" className="text-sm text-danger">
            {actionError}
          </p>
        )}
        {confirming ? (
          <div className="space-y-3">
            <p role="alert" className="text-sm text-text">
              Yakin {user.is_active ? 'menonaktifkan' : 'mengaktifkan'} akun{' '}
              {user.full_name ?? 'ini'}?
              {user.is_active &&
                ' Pengguna tidak akan bisa masuk sampai diaktifkan kembali.'}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant={user.is_active ? 'danger' : 'primary'}
                size="sm"
                loading={busy}
                onClick={() => void applyActive(!user.is_active)}
              >
                {user.is_active ? 'Ya, nonaktifkan' : 'Ya, aktifkan'}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => setConfirming(false)}
              >
                Batal
              </Button>
            </div>
          </div>
        ) : (
          <Button
            variant="secondary"
            onClick={() => setConfirming(true)}
          >
            {user.is_active ? 'Nonaktifkan akun' : 'Aktifkan akun'}
          </Button>
        )}
      </section>
    </div>
  )
}
