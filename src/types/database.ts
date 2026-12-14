export type Role = 'student' | 'teacher' | 'admin'

export type Profile = {
  id: string
  full_name: string | null
  avatar_url: string | null
  role: Role
  is_active: boolean
  created_at: string
  updated_at: string
}

export const ROLE_HOME: Record<Role, string> = {
  student: '/siswa',
  teacher: '/guru',
  admin: '/admin',
}

export type TeacherDashboardSummary = {
  total_courses: number
  published_courses: number
  draft_courses: number
  pending_review: number
  changes_requested: number
  rejected_courses: number
  inactive_courses: number
  total_students: number
  estimated_revenue: number
}
