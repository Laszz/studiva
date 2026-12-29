import { Link, NavLink, Outlet } from 'react-router'
import { useAuth } from '../../hooks/useAuth'
import { ROLE_HOME } from '../../types/database'

const publicNav = [
  { to: '/', label: 'Beranda', end: true },
  { to: '/katalog', label: 'Katalog' },
  { to: '/langganan', label: 'Langganan' },
]

const footerLinks = [
  {
    heading: 'Jelajahi',
    links: [
      { to: '/', label: 'Beranda' },
      { to: '/katalog', label: 'Katalog' },
      { to: '/langganan', label: 'Langganan' },
    ],
  },
  {
    heading: 'Akun',
    links: [
      { to: '/masuk', label: 'Masuk' },
      { to: '/daftar', label: 'Daftar' },
      { to: '/lupa-password', label: 'Lupa kata sandi' },
    ],
  },
]

export function PublicLayout() {
  const { session, profile } = useAuth()

  return (
    <div className="flex min-h-svh flex-col bg-canvas">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3 lg:min-h-16 lg:flex-nowrap lg:py-0">
          <Link
            to="/"
            className="text-lg font-semibold text-primary-strong"
          >
            Studiva
          </Link>
          <nav
            aria-label="Navigasi utama"
            className="order-3 flex w-full items-center gap-5 text-sm font-medium sm:gap-7 lg:order-none lg:w-auto"
          >
            {publicNav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `whitespace-nowrap py-1 transition-colors hover:text-primary-strong ${
                    isActive
                      ? 'font-semibold text-primary-strong underline decoration-2 underline-offset-8'
                      : 'text-text-muted'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            {session && profile ? (
              <Link
                to={ROLE_HOME[profile.role]}
                className="inline-flex h-9 items-center justify-center rounded-md bg-primary-strong px-4 text-sm font-medium text-white transition-colors hover:bg-primary"
              >
                Dasbor
              </Link>
            ) : (
              <>
                <Link
                  to="/masuk"
                  className="inline-flex h-9 items-center justify-center rounded-md border border-primary-strong px-4 text-sm font-medium text-primary-strong transition-colors hover:bg-primary-strong hover:text-white"
                >
                  Masuk
                </Link>
                <Link
                  to="/daftar"
                  className="inline-flex h-9 items-center justify-center rounded-md bg-primary-strong px-4 text-sm font-medium text-white transition-colors hover:bg-primary"
                >
                  Daftar
                </Link>
              </>
            )}
          </div>
        </div>
      </header>
      <main className="w-full flex-1">
        <Outlet />
      </main>
      <footer className="border-t border-border bg-surface">
        <div className="mx-auto w-full max-w-6xl px-4 py-12">
          <Link
            to="/"
            className="text-3xl font-semibold tracking-tight text-primary-strong"
          >
            Studiva
          </Link>
          <p className="mt-2 text-base font-medium text-text sm:text-lg">
            Belajar terarah untuk siswa SMP &amp; SMA.
          </p>

          <div className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr]">
            <div>
              <h2 className="text-sm font-semibold uppercase tracking-[0.08em] text-text">
                Studiva
              </h2>
              <p className="mt-3 max-w-sm text-sm leading-relaxed text-text-muted">
                Platform belajar online yang menyatukan kursus mandiri dan
                langganan untuk siswa SMP dan SMA.
              </p>
              <p className="mt-3 text-sm leading-relaxed text-text-muted">
                Kursus, kuis, progres belajar, dan ulasan dalam satu tempat.
              </p>
            </div>

            {footerLinks.map((section) => (
              <div key={section.heading}>
                <h2 className="text-sm font-semibold uppercase tracking-[0.08em] text-text">
                  {section.heading}
                </h2>
                <ul className="mt-3 space-y-2.5">
                  {section.links.map((link) => (
                    <li key={link.to}>
                      <Link
                        to={link.to}
                        className="text-sm text-primary-strong transition-colors hover:underline"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="mt-10 flex flex-col gap-3 border-t border-border pt-5 text-xs text-text-muted sm:flex-row sm:items-center sm:justify-between">
            <p>© {new Date().getFullYear()} Studiva. Semua hak dilindungi.</p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <Link
                to="/bantuan"
                className="font-medium text-primary-strong underline-offset-4 hover:underline"
              >
                Bantuan
              </Link>
              <Link
                to="/kebijakan-privasi"
                className="font-medium text-primary-strong underline-offset-4 hover:underline"
              >
                Kebijakan Privasi
              </Link>
              <Link
                to="/ketentuan-penggunaan"
                className="font-medium text-primary-strong underline-offset-4 hover:underline"
              >
                Ketentuan Penggunaan
              </Link>
              <p>Untuk siswa SMP &amp; SMA</p>
            </div>
          </div>
        </div>
      </footer>
    </div>
  )
}
