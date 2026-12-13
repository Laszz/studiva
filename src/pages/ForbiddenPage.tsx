import { Link } from 'react-router'

export default function ForbiddenPage() {
  return (
    <div className="grid min-h-svh place-items-center bg-canvas p-6 text-center">
      <div>
        <p className="text-6xl font-bold text-primary-strong">403</p>
        <h1 className="mt-2 text-xl font-semibold text-text">
          Akses ditolak
        </h1>
        <p className="mt-1 text-text-muted">
          Kamu tidak punya izin membuka halaman ini.
        </p>
        <Link
          to="/"
          className="mt-4 inline-block text-primary-strong underline"
        >
          Kembali ke beranda
        </Link>
      </div>
    </div>
  )
}
