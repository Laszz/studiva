export type CourseStatus =
  | 'draft'
  | 'pending_review'
  | 'changes_requested'
  | 'published'
  | 'rejected'
  | 'inactive'

export type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info'

export const statusMeta: Record<CourseStatus, { label: string; tone: BadgeTone }> = {
  draft: { label: 'Draf', tone: 'neutral' },
  pending_review: { label: 'Menunggu review', tone: 'warning' },
  changes_requested: { label: 'Perlu revisi', tone: 'info' },
  published: { label: 'Terbit', tone: 'success' },
  rejected: { label: 'Ditolak', tone: 'danger' },
  inactive: { label: 'Nonaktif', tone: 'neutral' },
}

export const statusOrder: CourseStatus[] = [
  'draft',
  'pending_review',
  'changes_requested',
  'published',
  'rejected',
  'inactive',
]
