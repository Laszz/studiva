import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import {
  ArrowClockwise,
  CheckCircle,
  PencilSimple,
  Star,
} from '@phosphor-icons/react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Spinner } from '../../components/ui/Spinner'

type ReviewItem = {
  id: string
  course_id: string
  course_title: string
  course_slug: string
  rating: number
  comment: string
  is_visible: boolean
  created_at: string
  updated_at: string
  has_access: boolean
}

type AvailableCourse = {
  course_id: string
  title: string
  slug: string
  teacher_name: string
}

type ReviewOverview = {
  reviews: ReviewItem[]
  available_courses: AvailableCourse[]
}

type ReviewDraft = {
  rating: number
  comment: string
}

const EMPTY_DRAFT: ReviewDraft = { rating: 0, comment: '' }

function formatDate(value: string): string {
  return new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' }).format(
    new Date(value),
  )
}

function validateDraft(draft: ReviewDraft): string {
  if (
    !Number.isInteger(draft.rating) ||
    draft.rating < 1 ||
    draft.rating > 5
  ) {
    return 'Pilih rating 1 sampai 5.'
  }
  const comment = draft.comment.trim()
  if (comment.length < 5) return 'Komentar minimal 5 karakter.'
  if (comment.length > 1000) return 'Komentar maksimal 1000 karakter.'
  return ''
}

function rpcMessage(error: unknown, fallback: string): string {
  const message = (error as { message?: unknown } | null)?.message
  if (typeof message !== 'string' || !message.trim()) return fallback
  if (/failed to fetch|networkerror|network (error|request failed)|load failed/i.test(message)) {
    return 'Tidak dapat terhubung ke server. Coba lagi.'
  }
  return message
}

function StarsDisplay({ rating }: { rating: number }) {
  return (
    <span
      className="inline-flex items-center gap-0.5"
      role="img"
      aria-label={`Rating ${rating} dari 5`}
    >
      {[1, 2, 3, 4, 5].map((value) => (
        <Star
          key={value}
          size={16}
          weight={value <= rating ? 'fill' : 'regular'}
          className={value <= rating ? 'text-warning' : 'text-text-muted'}
          aria-hidden="true"
        />
      ))}
    </span>
  )
}

function ReviewForm({
  formId,
  draft,
  busy,
  error,
  submitLabel,
  busyLabel,
  onChange,
  onSubmit,
  onCancel,
}: {
  formId: string
  draft: ReviewDraft
  busy: boolean
  error: string
  submitLabel: string
  busyLabel: string
  onChange: (next: ReviewDraft) => void
  onSubmit: () => void
  onCancel: () => void
}) {
  const commentId = `${formId}-komentar`
  return (
    <form
      className="mt-4 space-y-4 border-t border-border pt-4"
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit()
      }}
      noValidate
    >
      <fieldset disabled={busy}>
        <legend className="text-sm font-medium text-text">
          Rating (1–5)
        </legend>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                aria-label={`${value} bintang`}
                aria-pressed={draft.rating === value}
                onClick={() => onChange({ ...draft, rating: value })}
                className={`inline-flex size-9 items-center justify-center rounded-md border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-strong disabled:cursor-not-allowed disabled:opacity-60 ${
                  draft.rating === value
                    ? 'border-primary-strong bg-primary-strong/10'
                    : 'border-border bg-surface hover:bg-surface-muted/30'
                }`}
              >
                <Star
                  size={20}
                  weight={value <= draft.rating ? 'fill' : 'regular'}
                  className={
                    value <= draft.rating ? 'text-warning' : 'text-text-muted'
                  }
                  aria-hidden="true"
                />
              </button>
            ))}
          </div>
          <span className="text-sm text-text-muted">
            {draft.rating > 0
              ? `${draft.rating} dari 5`
              : 'Belum memilih rating'}
          </span>
        </div>
      </fieldset>

      <div>
        <label htmlFor={commentId} className="text-sm font-medium text-text">
          Komentar
        </label>
        <textarea
          id={commentId}
          rows={4}
          required
          minLength={5}
          maxLength={1000}
          disabled={busy}
          value={draft.comment}
          onChange={(event) =>
            onChange({ ...draft, comment: event.target.value })
          }
          placeholder="Ceritakan pengalaman belajarmu di kursus ini."
          aria-invalid={error ? true : undefined}
          aria-describedby={`${commentId}-bantuan`}
          className={`mt-1 w-full rounded-md border bg-surface px-3 py-2 text-sm text-text outline-none transition-colors placeholder:text-text-muted focus:border-primary-strong disabled:opacity-60 ${
            error ? 'border-danger' : 'border-border'
          }`}
        />
        <div
          id={`${commentId}-bantuan`}
          className="mt-1 flex flex-wrap justify-between gap-2 text-xs text-text-muted"
        >
          <span>Wajib diisi, 5–1000 karakter.</span>
          <span>{draft.comment.trim().length}/1000</span>
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="break-words rounded-md border border-danger/30 bg-danger/5 p-3 text-sm text-danger"
        >
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" loading={busy}>
          {busy ? busyLabel : submitLabel}
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={busy}
          onClick={onCancel}
        >
          Batal
        </Button>
      </div>
    </form>
  )
}

export default function StudentReviewsPage() {
  const { profile, loading: authLoading } = useAuth()
  const userId = profile?.id

  const [data, setData] = useState<ReviewOverview | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState<{ kind: 'create' | 'update'; id: string } | null>(
    null,
  )
  const [formError, setFormError] = useState('')
  const [createCourseId, setCreateCourseId] = useState<string | null>(null)
  const [createDraft, setCreateDraft] = useState<ReviewDraft>(EMPTY_DRAFT)
  const [editReviewId, setEditReviewId] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState<ReviewDraft>(EMPTY_DRAFT)

  useEffect(() => {
    if (!userId) return
    let active = true

    const load = async () => {
      setLoading(true)
      setError('')
      try {
        const { data: result, error: rpcError } = await supabase.rpc(
          'student_review_overview',
        )
        if (!active) return
        if (rpcError || !result) {
          setError('Ulasan gagal dimuat. Coba lagi.')
          return
        }
        setData(result as ReviewOverview)
      } catch {
        if (active) setError('Ulasan gagal dimuat. Coba lagi.')
      } finally {
        if (active) setLoading(false)
      }
    }

    void load()
    return () => {
      active = false
    }
  }, [userId, reloadKey])

  const openCreate = (courseId: string) => {
    setEditReviewId(null)
    setEditDraft(EMPTY_DRAFT)
    setCreateCourseId(courseId)
    setCreateDraft(EMPTY_DRAFT)
    setFormError('')
    setNotice('')
  }

  const openEdit = (review: ReviewItem) => {
    setCreateCourseId(null)
    setCreateDraft(EMPTY_DRAFT)
    setEditReviewId(review.id)
    setEditDraft({ rating: review.rating, comment: review.comment })
    setFormError('')
    setNotice('')
  }

  const closeForms = () => {
    if (busy) return
    setCreateCourseId(null)
    setEditReviewId(null)
    setCreateDraft(EMPTY_DRAFT)
    setEditDraft(EMPTY_DRAFT)
    setFormError('')
  }

  const handleCreate = async (course: AvailableCourse) => {
    if (busy) return
    const validation = validateDraft(createDraft)
    if (validation) {
      setFormError(validation)
      return
    }

    setBusy({ kind: 'create', id: course.course_id })
    setFormError('')
    setNotice('')
    try {
      const { error: rpcError } = await supabase.rpc('create_student_review', {
        p_course_id: course.course_id,
        p_rating: createDraft.rating,
        p_comment: createDraft.comment.trim(),
      })
      if (rpcError) {
        setFormError(
          rpcMessage(rpcError, 'Ulasan gagal dikirim. Coba lagi.'),
        )
        return
      }
      setCreateCourseId(null)
      setCreateDraft(EMPTY_DRAFT)
      setNotice('Ulasan berhasil dikirim.')
      setReloadKey((value) => value + 1)
    } catch {
      setFormError('Tidak dapat terhubung ke server. Coba lagi.')
    } finally {
      setBusy(null)
    }
  }

  const handleUpdate = async (review: ReviewItem) => {
    if (busy) return
    const validation = validateDraft(editDraft)
    if (validation) {
      setFormError(validation)
      return
    }

    setBusy({ kind: 'update', id: review.id })
    setFormError('')
    setNotice('')
    try {
      const { error: rpcError } = await supabase.rpc('update_student_review', {
        p_review_id: review.id,
        p_rating: editDraft.rating,
        p_comment: editDraft.comment.trim(),
      })
      if (rpcError) {
        setFormError(
          rpcMessage(rpcError, 'Ulasan gagal diperbarui. Coba lagi.'),
        )
        return
      }
      setEditReviewId(null)
      setEditDraft(EMPTY_DRAFT)
      setNotice('Ulasan berhasil diperbarui.')
      setReloadKey((value) => value + 1)
    } catch {
      setFormError('Tidak dapat terhubung ke server. Coba lagi.')
    } finally {
      setBusy(null)
    }
  }

  if (authLoading || (!userId && loading)) {
    return (
      <div className="mx-auto w-full max-w-5xl">
        <Spinner label="Memuat ulasan..." />
      </div>
    )
  }

  if (error) {
    return (
      <div className="mx-auto w-full max-w-5xl">
        <div
          role="alert"
          className="rounded-lg border border-danger/30 bg-danger/5 p-6"
        >
          <p className="text-sm text-danger">{error}</p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="mt-4"
            onClick={() => setReloadKey((value) => value + 1)}
          >
            <ArrowClockwise size={15} aria-hidden="true" /> Coba lagi
          </Button>
        </div>
      </div>
    )
  }

  if (loading || !data) {
    return (
      <div className="mx-auto w-full max-w-5xl">
        <Spinner label="Memuat ulasan..." />
      </div>
    )
  }

  const reviews = data.reviews ?? []
  const availableCourses = data.available_courses ?? []

  return (
    <div className="mx-auto w-full max-w-5xl space-y-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-text">
          Ulasan Saya
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-text-muted">
          Berikan rating dan komentar untuk kursus yang dapat kamu akses. Satu
          kursus memiliki satu ulasan yang dapat diperbarui kapan saja selama
          akses masih berlaku.
        </p>
      </header>

      {notice && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-success/30 bg-success/5 p-4"
        >
          <CheckCircle
            size={20}
            className="mt-0.5 shrink-0 text-success"
            aria-hidden="true"
          />
          <p className="text-sm font-medium text-text">{notice}</p>
        </div>
      )}

      {reviews.length === 0 && availableCourses.length === 0 && (
        <EmptyState
          title="Belum ada ulasan"
          description="Ulasan dapat ditulis setelah kamu memiliki akses ke kursus. Akses dapat diperoleh melalui pembelian kursus atau langganan aktif."
          action={
            <Link
              to="/siswa/kursus"
              className="inline-flex h-10 items-center justify-center rounded-md bg-primary-strong px-4 text-sm font-medium text-white transition-colors hover:bg-primary"
            >
              Lihat kursus saya
            </Link>
          }
        />
      )}

      {reviews.length > 0 && (
        <section aria-labelledby="ulasan-saya-heading">
          <div>
            <h2
              id="ulasan-saya-heading"
              className="text-lg font-semibold text-text"
            >
              Ulasan saya
            </h2>
            <p className="mt-1 text-sm text-text-muted">
              Ulasan yang kamu tulis hanya dapat diedit olehmu. Nama penulis
              ditampilkan tersamar sebagai “Siswa” di halaman publik.
            </p>
          </div>

          <ul className="mt-4 space-y-4">
            {reviews.map((review) => {
              const isEditing = editReviewId === review.id
              const isBusy =
                busy?.kind === 'update' && busy.id === review.id
              return (
                <li
                  key={review.id}
                  className="rounded-lg border border-border bg-surface p-5 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      {review.is_visible ? (
                        <Link
                          to={`/kursus/${review.course_slug}`}
                          className="break-words text-base font-semibold text-text hover:underline"
                        >
                          {review.course_title}
                        </Link>
                      ) : (
                        <h3 className="break-words text-base font-semibold text-text">
                          {review.course_title}
                        </h3>
                      )}
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <StarsDisplay rating={review.rating} />
                        <span className="text-sm text-text-muted">
                          {review.rating} dari 5
                        </span>
                      </div>
                    </div>
                    <Badge tone={review.is_visible ? 'success' : 'warning'}>
                      {review.is_visible
                        ? 'Tampil di publik'
                        : 'Disembunyikan Admin'}
                    </Badge>
                  </div>

                  {!isEditing && (
                    <>
                      <p className="mt-3 whitespace-pre-line break-words text-sm leading-relaxed text-text">
                        {review.comment}
                      </p>
                      {!review.is_visible && (
                        <p className="mt-2 text-xs text-text-muted">
                          Ulasan ini disembunyikan oleh Admin dan tidak tampil
                          di halaman publik.
                        </p>
                      )}
                      <p className="mt-3 text-xs text-text-muted">
                        Diperbarui {formatDate(review.updated_at)}
                      </p>
                    </>
                  )}

                  {isEditing ? (
                    <ReviewForm
                      formId={`edit-${review.id}`}
                      draft={editDraft}
                      busy={isBusy}
                      error={formError}
                      submitLabel="Simpan perubahan"
                      busyLabel="Menyimpan..."
                      onChange={(next) => {
                        setEditDraft(next)
                        setFormError('')
                      }}
                      onSubmit={() => void handleUpdate(review)}
                      onCancel={closeForms}
                    />
                  ) : (
                    <div className="mt-4 border-t border-border pt-4">
                      {review.has_access ? (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={busy !== null}
                          onClick={() => openEdit(review)}
                        >
                          <PencilSimple size={15} aria-hidden="true" />
                          Edit ulasan
                        </Button>
                      ) : (
                        <p className="text-sm text-text-muted">
                          Akses kursus sudah tidak aktif sehingga ulasan tidak
                          dapat diedit.
                        </p>
                      )}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {availableCourses.length > 0 && (
        <section aria-labelledby="beri-ulasan-heading">
          <div>
            <h2
              id="beri-ulasan-heading"
              className="text-lg font-semibold text-text"
            >
              Beri ulasan
            </h2>
            <p className="mt-1 text-sm text-text-muted">
              Pilih kursus yang dapat kamu akses untuk menulis ulasan baru.
            </p>
          </div>

          <ul className="mt-4 grid gap-4 lg:grid-cols-2">
            {availableCourses.map((course) => {
              const isOpen = createCourseId === course.course_id
              const isBusy =
                busy?.kind === 'create' && busy.id === course.course_id
              return (
                <li
                  key={course.course_id}
                  className="flex min-w-0 flex-col rounded-lg border border-border bg-surface p-5 shadow-sm"
                >
                  <h3 className="break-words text-base font-semibold text-text">
                    {course.title}
                  </h3>
                  <p className="mt-1 break-words text-sm text-text-muted">
                    Guru/penyelenggara: {course.teacher_name}
                  </p>

                  {isOpen ? (
                    <ReviewForm
                      formId={`create-${course.course_id}`}
                      draft={createDraft}
                      busy={isBusy}
                      error={formError}
                      submitLabel="Kirim ulasan"
                      busyLabel="Mengirim..."
                      onChange={(next) => {
                        setCreateDraft(next)
                        setFormError('')
                      }}
                      onSubmit={() => void handleCreate(course)}
                      onCancel={closeForms}
                    />
                  ) : (
                    <div className="mt-4 border-t border-border pt-4">
                      <Button
                        type="button"
                        size="sm"
                        disabled={busy !== null}
                        onClick={() => openCreate(course.course_id)}
                      >
                        Tulis ulasan
                      </Button>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </div>
  )
}
