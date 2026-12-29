import { Link, NavLink, Outlet, useNavigate } from 'react-router'
import { SignOut } from '@phosphor-icons/react'
import { useAuth } from '../../hooks/useAuth'
import type { Role } from '../../types/database'
import { Button } from '../ui/Button'

type Item = { label: string; to?: string }

const menus: Record<Role, Item[]> = {
  student: [
    { label: 'Ringkasan', to: '/siswa' },
    { label: 'Kursus Saya', to: '/siswa/kursus' },
    { label: 'Langganan Saya', to: '/siswa/langganan' },
    { label: 'Sertifikat', to: '/siswa/sertifikat' },
    { label: 'Ulasan Saya', to: '/siswa/ulasan' },
    { label: 'Notifikasi', to: '/siswa/notifikasi' },
    { label: 'Progres Belajar' },
    { label: 'Riwayat Pembelian', to: '/siswa/transaksi' },
    { label: 'Profil', to: '/siswa/profil' },
  ],
  teacher: [
    { label: 'Ringkasan', to: '/guru' },
    { label: 'Profil', to: '/guru/profil' },
    { label: 'Kursus Saya', to: '/guru/kursus' },
    { label: 'Notifikasi', to: '/guru/notifikasi' },
    { label: 'Materi' },
  ],
  admin: [
    { label: 'Ringkasan', to: '/admin' },
    { label: 'Pengguna', to: '/admin/pengguna' },
    { label: 'Review', to: '/admin/review' },
    { label: 'Kursus', to: '/admin/kursus' },
    { label: 'Kategori', to: '/admin/kategori' },
    { label: 'Paket', to: '/admin/paket' },
    { label: 'Transaksi', to: '/admin/transaksi' },
    { label: 'Payment events', to: '/admin/payment-events' },
    { label: 'Refund', to: '/admin/refund' },
    { label: 'Moderasi Ulasan', to: '/admin/ulasan' },
    { label: 'Laporan', to: '/admin/laporan' },
    { label: 'Audit Log', to: '/admin/audit-log' },
  ],
}

const roleLabel: Record<Role, string> = {
  student: 'Siswa',
  teacher: 'Guru',
  admin: 'Admin',
}

export function DashboardLayout() {
  const { profile, displayName, signOut } = useAuth()
  const navigate = useNavigate()

  if (!profile) return null

  const items = menus[profile.role]

  const handleSignOut = async () => {
    await signOut()
    navigate('/masuk', { replace: true })
  }

  return (
    <div className="flex min-h-svh bg-canvas">
      <aside className="hidden w-64 shrink-0 border-r border-border bg-surface p-4 md:block">
        <Link
          to="/"
          className="mb-6 block text-lg font-semibold text-primary-strong"
        >
          Studiva
        </Link>
        <nav aria-label="Menu utama">
          <ul className="space-y-1">
            {items.map((item) => (
              <li key={item.label}>
                {item.to ? (
                  <NavLink
                    to={item.to}
                    end
                    className={({ isActive }) =>
                      `block rounded-md px-3 py-2 text-sm font-medium ${
                        isActive
                          ? 'bg-surface-muted/40 text-primary-strong'
                          : 'text-text hover:bg-surface-muted/20'
                      }`
                    }
                  >
                    {item.label}
                  </NavLink>
                ) : (
                  <span
                    className="block cursor-default rounded-md px-3 py-2 text-sm text-text-muted/60"
                    title="Segera hadir"
                  >
                    {item.label}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between gap-4 border-b border-border bg-surface px-4">
          <div className="flex min-w-0 items-center gap-2">
            <span className="shrink-0 rounded-full bg-primary-strong/10 px-2.5 py-0.5 text-xs font-medium text-primary-strong">
              {roleLabel[profile.role]}
            </span>
            <span className="truncate text-sm font-medium text-text">
              {displayName ?? 'Pengguna'}
            </span>
          </div>
          <Button variant="secondary" size="sm" onClick={handleSignOut}>
            <SignOut size={16} aria-hidden="true" /> Keluar
          </Button>
        </header>
        <main className="flex-1 p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
