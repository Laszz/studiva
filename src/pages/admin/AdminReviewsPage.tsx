import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Spinner } from '../../components/ui/Spinner'

type ReviewRow = {
  id: string
  course_id: string
  course_title: string
  course_slug: string
  rating: number
  comment: string
  is_visible: boolean
  hidden_reason: string | null
  hidden_note: string | null
  hidden_at: string | null
  created_at: string
  updated_at: string
}

const REASON_MAX = 100
const NOTE_MAX = 500

function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

function actionErrorMessage(error: unknown, fallback: string): string {
  const message = (error as { message?: unknown } | null)?.message
  if (typeof message !== 'string' || !message.trim()) return fallback
  if (
    /failed to fetch|networkerror|network (error|request failed)|load failed/i.test(
      message,
    )
  ) {
    return 'Tidak dapat terhubung ke server. Coba lagi.'
  }
  return message
}

function DetailField({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-text-muted">{label}</dt>
      <dd className="mt-0.5 break-words text-sm text-text">{children}</dd>
    </div>
  )
}

export default function AdminReviewsPage() {
  const [reviews, setReviews] = useState<ReviewRow[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  const [activeReviewId, setActiveReviewId] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const [note, setNote] = useState('')
  const [formError, setFormError] = useState('')
  const [busyReviewId, setBusyReviewId] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')

  useEffect(() => {
    let active = true

    const load = async () => {
      setLoading(true)
      setLoadError('')
      try {
        const { data, error } = await supabase.rpc('admin_list_reviews')
        if (!active) return
        if (error) {
          setLoadError('Ulasan gagal dimuat. Coba lagi.')
          return
        }
        const payload = data as { reviews?: ReviewRow[] } | null
        setReviews(Array.isArray(payload?.reviews) ? payload.reviews : [])
      } catch {
        if (active) setLoadError('Ulasan gagal dimuat. Coba lagi.')
      } finally {
        if (active) setLoading(false)
      }
    }

    void load()
    return () => {
      active = false
    }
  }, [reloadKey])

  const toggleHideForm = (review: ReviewRow) => {
    setNotice('')
    setActionError('')
    setFormError('')
    if (activeReviewId === review.id) {
      setActiveReviewId(null)
      return
    }
    setActiveReviewId(review.id)
    setReason('')
    setNote('')
  }

  const hideReview = async (
    event: React.FormEvent<HTMLFormElement>,
    review: ReviewRow,
  ) => {
    event.preventDefault()
    setNotice('')
    setActionError('')
    setFormError('')

    const trimmedReason = reason.trim()
    const trimmedNote = note.trim()
    if (!trimmedReason) {
      setFormError('Alasan penyembunyian wajib diisi.')
      return
    }
    if (trimmedReason.length > REASON_MAX) {
      setFormError(`Alasan maksimal ${REASON_MAX} karakter.`)
      return
    }
    if (trimmedNote.length > NOTE_MAX) {
      setFormError(`Catatan maksimal ${NOTE_MAX} karakter.`)
      return
    }

    setBusyReviewId(review.id)
    try {
      const { error } = await supabase.rpc('admin_hide_review', {
        p_review_id: review.id,
        p_reason: trimmedReason,
        p_note: trimmedNote || null,
      })
      if (error) {
        setFormError(
          actionErrorMessage(error, 'Ulasan gagal disembunyikan. Coba lagi.'),
        )
        return
      }
      setNotice('Ulasan berhasil disembunyikan dari halaman publik.')
      setActiveReviewId(null)
      setReloadKey((value) => value + 1)
    } catch (error) {
      setFormError(
        actionErrorMessage(error, 'Ulasan gagal disembunyikan. Coba lagi.'),
      )
    } finally {
      setBusyReviewId(null)
    }
  }

  const restoreReview = async (review: ReviewRow) => {
    setNotice('')
    setActionError('')
    setBusyReviewId(review.id)
    try {
      const { error } = await supabase.rpc('admin_restore_review', {
        p_review_id: review.id,
      })
      if (error) {
        setActionError(
          actionErrorMessage(error, 'Ulasan gagal ditampilkan kembali. Coba lagi.'),
        )
        return
      }
      setNotice('Ulasan berhasil ditampilkan kembali di halaman publik.')
      setActiveReviewId(null)
      setReloadKey((value) => value + 1)
    } catch (error) {
      setActionError(
        actionErrorMessage(error, 'Ulasan gagal ditampilkan kembali. Coba lagi.'),
      )
    } finally {
      setBusyReviewId(null)
    }
  }

  if (loading) {
    return <Spinner label="Memuat ulasan…" />
  }

  const header = (
    <div>
      <h1 className="text-2xl font-semibold text-text">Moderasi Ulasan</h1>
      <p className="mt-1 text-sm text-text-muted">
        Tinjau ulasan siswa dan sembunyikan ulasan yang melanggar kebijakan.
        Ulasan tersembunyi tidak tampil di halaman publik dan tidak dihitung
        dalam rata-rata rating.
      </p>
    </div>
  )

  if (loadError) {
    return (
      <div className="space-y-4">
        {header}
        <p role="alert" className="text-sm text-danger">
          {loadError}
        </p>
        <Button
          variant="secondary"
          onClick={() => setReloadKey((value) => value + 1)}
        >
          Coba lagi
        </Button>
      </div>
    )
  }

  const hiddenCount = reviews.filter((review) => !review.is_visible).length
  const visibleCount = reviews.length - hiddenCount

  return (
    <div className="space-y-8">
      {header}

      <p className="text-sm text-text-muted">
        Identitas penulis ulasan disamarkan sebagai “Siswa”. Tindakan moderasi
        dicatat ke audit log.
      </p>

      {notice && (
        <p role="status" className="text-sm text-success">
          {notice}
        </p>
      )}
      {actionError && (
        <p role="alert" className="text-sm text-danger">
          {actionError}
        </p>
      )}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-semibold text-text">Daftar ulasan</h2>
          <Badge tone="neutral">{reviews.length}</Badge>
          <Badge tone="success">{visibleCount} tampil</Badge>
          <Badge tone="warning">{hiddenCount} tersembunyi</Badge>
        </div>

        {reviews.length === 0 ? (
          <EmptyState
            title="Belum ada ulasan"
            description="Ulasan siswa yang dibuat akan tampil di sini untuk dimoderasi."
          />
        ) : (
          <ul className="space-y-3">
            {reviews.map((review) => {
              const open = activeReviewId === review.id
              const busy = busyReviewId === review.id
              const formId = `hide-review-form-${review.id}`
              return (
                <li
                  key={review.id}
                  className="rounded-lg border border-border bg-surface p-4"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 space-y-1.5">
                      <p className="break-words font-medium text-text">
                        {review.course_title}
                      </p>
                      <p className="text-sm text-text-muted">
                        Penulis: Siswa (identitas disamarkan) · Rating{' '}
                        {review.rating} dari 5
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={review.is_visible ? 'success' : 'warning'}>
                          {review.is_visible
                            ? 'Tampil di publik'
                            : 'Disembunyikan'}
                        </Badge>
                        {!review.is_visible && review.hidden_at && (
                          <span className="text-xs text-text-muted">
                            Disembunyikan {formatDateTime(review.hidden_at)}
                          </span>
                        )}
                      </div>
                    </div>

                    {review.is_visible ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        className="shrink-0 self-start"
                        aria-expanded={open}
                        aria-controls={open ? formId : undefined}
                        disabled={busy}
                        onClick={() => toggleHideForm(review)}
                      >
                        {open ? 'Tutup formulir' : 'Sembunyikan'}
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        className="shrink-0 self-start"
                        loading={busy}
                        onClick={() => void restoreReview(review)}
                      >
                        Tampilkan kembali
                      </Button>
                    )}
                  </div>

                  <p className="mt-3 whitespace-pre-line break-words text-sm leading-relaxed text-text">
                    {review.comment}
                  </p>

                  <dl className="mt-4 grid gap-4 border-t border-border pt-4 sm:grid-cols-2 lg:grid-cols-3">
                    <DetailField label="Dibuat">
                      {formatDateTime(review.created_at)}
                    </DetailField>
                    <DetailField label="Diperbarui">
                      {formatDateTime(review.updated_at)}
                    </DetailField>
                    <DetailField label="ID Ulasan">
                      <span className="break-all font-mono text-xs">
                        {review.id}
                      </span>
                    </DetailField>
                    {!review.is_visible && (
                      <>
                        <DetailField label="Alasan disembunyikan">
                          {review.hidden_reason ?? '—'}
                        </DetailField>
                        <DetailField label="Catatan">
                          <span className="whitespace-pre-wrap">
                            {review.hidden_note ?? '—'}
                          </span>
                        </DetailField>
                      </>
                    )}
                  </dl>

                  {review.is_visible && open && (
                    <form
                      id={formId}
                      className="mt-4 space-y-4 border-t border-border pt-4"
                      onSubmit={(event) => void hideReview(event, review)}
                    >
                      {formError && (
                        <p role="alert" className="text-sm text-danger">
                          {formError}
                        </p>
                      )}

                      <div className="grid gap-4 sm:grid-cols-2">
                        <label
                          htmlFor={`alasan-ulasan-${review.id}`}
                          className="block"
                        >
                          <span className="mb-1 block text-sm font-medium text-text">
                            Alasan penyembunyian
                          </span>
                          <input
                            id={`alasan-ulasan-${review.id}`}
                            type="text"
                            maxLength={REASON_MAX}
                            required
                            value={reason}
                            disabled={busy}
                            placeholder="Contoh: spam, konten kasar, informasi menyesatkan"
                            onChange={(event) => setReason(event.target.value)}
                            className="h-11 w-full rounded-md border border-border bg-surface px-3 text-base text-text outline-none transition-colors focus:border-primary-strong"
                          />
                        </label>

                        <label
                          htmlFor={`catatan-ulasan-${review.id}`}
                          className="block sm:col-span-2"
                        >
                          <span className="mb-1 block text-sm font-medium text-text">
                            Catatan (opsional)
                          </span>
                          <textarea
                            id={`catatan-ulasan-${review.id}`}
                            rows={3}
                            maxLength={NOTE_MAX}
                            value={note}
                            disabled={busy}
                            placeholder="Detail tambahan untuk audit moderasi"
                            onChange={(event) => setNote(event.target.value)}
                            className="w-full rounded-md border border-border bg-surface px-3 py-2 text-base text-text outline-none transition-colors focus:border-primary-strong"
                          />
                        </label>
                      </div>

                      <p className="text-xs text-text-muted">
                        Ulasan akan hilang dari halaman publik dan rata-rata
                        rating publik dihitung ulang tanpa ulasan ini.
                      </p>

                      <div className="flex flex-wrap gap-2">
                        <Button type="submit" size="sm" loading={busy}>
                          Simpan dan sembunyikan
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={busy}
                          onClick={() => setActiveReviewId(null)}
                        >
                          Batal
                        </Button>
                      </div>
                    </form>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
