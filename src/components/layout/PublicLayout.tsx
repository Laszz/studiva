import { Link, Outlet } from 'react-router'
import { useAuth } from '../../hooks/useAuth'
import { ROLE_HOME } from '../../types/database'

export function PublicLayout() {
  const { session, profile } = useAuth()

  return (
    <div className="flex min-h-svh flex-col bg-canvas">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4">
          <Link
            to="/"
            className="text-lg font-semibold text-primary-strong"
          >
            Studiva
          </Link>
          <nav>
            {session && profile ? (
              <Link
                to={ROLE_HOME[profile.role]}
                className="text-sm font-medium text-primary-strong hover:underline"
              >
                Dasbor
              </Link>
            ) : (
              <div className="flex items-center gap-4">
                <Link
                  to="/masuk"
                  className="text-sm font-medium text-primary-strong hover:underline"
                >
                  Masuk
                </Link>
                <Link
                  to="/daftar"
                  className="rounded-md bg-primary-strong px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-primary"
                >
                  Daftar
                </Link>
              </div>
            )}
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
        <Outlet />
      </main>
      <footer className="border-t border-border bg-surface py-4 text-center text-sm text-text-muted">
        © {new Date().getFullYear()} Studiva
      </footer>
    </div>
  )
}
