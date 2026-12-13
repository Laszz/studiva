import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from '../../hooks/useAuth'
import { ROLE_HOME, type Role } from '../../types/database'
import { Spinner } from '../ui/Spinner'

export function RoleGuard({ allow }: { allow: Role[] }) {
  const { session, profile, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <div className="grid min-h-svh place-items-center">
        <Spinner />
      </div>
    )
  }

  if (!session) {
    return <Navigate to="/masuk" replace state={{ from: location.pathname }} />
  }

  if (!profile || !profile.is_active) {
    return <Navigate to="/403" replace />
  }

  if (!allow.includes(profile.role)) {
    return <Navigate to={ROLE_HOME[profile.role]} replace />
  }

  return <Outlet />
}
