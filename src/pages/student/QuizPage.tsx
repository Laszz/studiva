import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import { ArrowLeft, CheckCircle, Clock, Lock, WarningCircle } from '@phosphor-icons/react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Spinner } from '../../components/ui/Spinner'

type CourseRef = {
  id: string
  title: string
  slug: string
  access_type: 'lifetime' | 'subscription'
}

type SectionRef = {
  id: string
  title: string
}

type QuizMeta = {
  id: string
  section_id: string
  title: string
  passing_score: number
}

type Attempt = {
  id: string
  score: number
  passed: boolean
  submitted_at: string
}

type Overview = {
  locked: boolean
  has_active_quiz: boolean
  videos_total: number
  videos_completed: number
  quiz: QuizMeta | null
  attempts: Attempt[]
  passed: boolean
  best_score: number | null
}

type QuizOption = { key: string; text: string }

type Question = {
  id: string
  question_text: string
  order_index: number
  options: QuizOption[]
}

type QuizData = Overview & { questions?: Question[] }

type SubmitResult = {
  score: number
  passed: boolean
  attempt_id: string
  passing_score: number
  course_completed: boolean
}

type ReviewQuestion = {
  question_id: string
  question_text: string
  order_index: number
  options: QuizOption[]
  selected_option_key: string | null
  is_correct: boolean
  correct_option_key: string | null
  explanation: string | null
}

type AttemptReview = {
  attempt: Attempt
  quiz: { id: string; title: string }
  questions: ReviewQuestion[]
}

function formatDateTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '-'
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

function optionLabel(options: QuizOption[], key: string | null): string {
  if (!key) return 'Tidak dijawab'
  const option = options.find((item) => item.key === key)
  return option ? `${option.key}. ${option.text}` : key
}

function AttemptResult({
  result,
  reviewLoading,
  reviewError,
  onRetryReview,
  onRetake,
}: {
  result: SubmitResult
  reviewLoading: boolean
  reviewError: string
  onRetryReview: () => void
  onRetake: () => void
}) {
  return (
    <section
      className={`rounded-lg border p-5 ${
        result.passed
          ? 'border-success/40 bg-success/5'
          : 'border-warning/40 bg-warning/5'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-text-muted">Hasil percobaan</p>
          <p className="mt-1 text-3xl font-semibold text-text">
            {result.score}
          </p>
        </div>
        <Badge tone={result.passed ? 'success' : 'danger'}>
          {result.passed ? 'Lulus' : 'Belum lulus'}
        </Badge>
      </div>
      <p className="mt-3 text-sm text-text-muted">
        Nilai lulus kuis ini {result.passing_score}.{' '}
        {result.passed
          ? 'Kamu sudah lulus kuis ini.'
          : 'Pelajari kembali materi modul, lalu ulangi kuis.'}
      </p>
      {result.passed && reviewLoading && (
        <Spinner label="Memuat pembahasan…" className="mt-3" />
      )}
      {result.passed && reviewError && (
        <div role="alert" className="mt-3 flex flex-wrap items-center gap-2 text-sm text-danger">
          <span>{reviewError}</span>
          <button
            type="button"
            onClick={onRetryReview}
            className="font-medium text-primary-strong underline"
          >
            Coba lagi
          </button>
        </div>
      )}
      {result.course_completed && (
        <p className="mt-3 text-sm font-medium text-success">
          Semua syarat kursus selesai. Kursusmu sudah ditandai selesai.
        </p>
      )}
      <div className="mt-4">
        <Button type="button" variant="secondary" onClick={onRetake}>
          {result.passed ? 'Kerjakan lagi' : 'Ulangi kuis'}
        </Button>
      </div>
    </section>
  )
}

function ReviewPanel({
  review,
  showRetake,
  onRetake,
}: {
  review: AttemptReview
  showRetake: boolean
  onRetake: () => void
}) {
  return (
    <section aria-labelledby="pembahasan-kuis" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="pembahasan-kuis" className="text-lg font-semibold text-text">
            Pembahasan kuis
          </h2>
          <p className="mt-1 text-sm text-text-muted">
            Percobaan {formatDateTime(review.attempt.submitted_at)} · skor{' '}
            {review.attempt.score}
          </p>
        </div>
        {showRetake && (
          <Button type="button" variant="secondary" onClick={onRetake}>
            Kerjakan lagi
          </Button>
        )}
      </div>
      <ol className="space-y-3">
        {review.questions.map((question, index) => (
          <li key={question.question_id}>
            <article className="rounded-lg border border-border bg-surface p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h3 className="min-w-0 break-words text-sm font-semibold text-text">
                  {index + 1}. {question.question_text}
                </h3>
                <Badge tone={question.is_correct ? 'success' : 'danger'}>
                  {question.is_correct ? 'Benar' : 'Salah'}
                </Badge>
              </div>
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex flex-wrap gap-x-2 gap-y-1">
                  <dt className="text-text-muted">Jawabanmu:</dt>
                  <dd className="break-words text-text">
                    {optionLabel(question.options, question.selected_option_key)}
                  </dd>
                </div>
                <div className="flex flex-wrap gap-x-2 gap-y-1">
                  <dt className="text-text-muted">Jawaban benar:</dt>
                  <dd className="break-words font-medium text-success">
                    {optionLabel(question.options, question.correct_option_key)}
                  </dd>
                </div>
                {question.explanation && (
                  <div>
                    <dt className="text-text-muted">Penjelasan</dt>
                    <dd className="mt-1 whitespace-pre-line break-words leading-relaxed text-text">
                      {question.explanation}
                    </dd>
                  </div>
                )}
              </dl>
            </article>
          </li>
        ))}
      </ol>
    </section>
  )
}

export default function QuizPage() {
  const { profile } = useAuth()
  const userId = profile?.id
  const { slug, sectionId } = useParams()

  const [course, setCourse] = useState<CourseRef | null>(null)
  const [section, setSection] = useState<SectionRef | null>(null)
  const [data, setData] = useState<QuizData | null>(null)
  const [lockedCourse, setLockedCourse] = useState<CourseRef | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [sectionMissing, setSectionMissing] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [result, setResult] = useState<SubmitResult | null>(null)
  const [review, setReview] = useState<AttemptReview | null>(null)
  const [reviewLoading, setReviewLoading] = useState<string | null>(null)
  const [reviewAttemptId, setReviewAttemptId] = useState<string | null>(null)
  const [reviewError, setReviewError] = useState('')

  const loadReview = useCallback(async (attemptId: string) => {
    setReviewLoading(attemptId)
    setReviewAttemptId(attemptId)
    setReviewError('')
    setReview(null)
    const { data: reviewData, error: reviewQueryError } = await supabase.rpc(
      'student_quiz_attempt_review',
      { p_attempt_id: attemptId },
    )
    setReviewLoading(null)
    if (reviewQueryError) {
      setReviewError(
        reviewQueryError.message || 'Pembahasan gagal dimuat. Coba lagi.',
      )
      return
    }
    setReview(reviewData as unknown as AttemptReview)
  }, [])

  useEffect(() => {
    if (!userId || !slug || !sectionId) return
    let active = true

    const load = async () => {
      setLoading(true)
      setError('')
      setNotFound(false)
      setSectionMissing(false)
      setLockedCourse(null)
      setCourse(null)
      setSection(null)
      setData(null)
      setAnswers({})
      setResult(null)
      setReview(null)
      setReviewError('')
      setReviewAttemptId(null)
      setSubmitError('')

      const { data: courseRow, error: courseError } = await supabase
        .from('courses')
        .select('id, title, slug, access_type')
        .eq('slug', slug)
        .eq('status', 'published')
        .maybeSingle()

      if (!active) return
      if (courseError) {
        setError('Kursus gagal dimuat. Coba lagi.')
        setLoading(false)
        return
      }
      if (!courseRow) {
        setNotFound(true)
        setLoading(false)
        return
      }

      const courseRef = courseRow as CourseRef
      const { data: allowed, error: accessError } = await supabase.rpc(
        'has_course_access',
        { p_course_id: courseRef.id },
      )

      if (!active) return
      if (accessError) {
        setError('Akses kursus gagal diperiksa. Coba lagi.')
        setLoading(false)
        return
      }
      if (allowed !== true) {
        setLockedCourse(courseRef)
        setLoading(false)
        return
      }

      const { data: sectionRow, error: sectionError } = await supabase
        .from('course_sections')
        .select('id, title')
        .eq('id', sectionId)
        .eq('course_id', courseRef.id)
        .is('archived_at', null)
        .maybeSingle()

      if (!active) return
      if (sectionError) {
        setError('Modul gagal dimuat. Coba lagi.')
        setLoading(false)
        return
      }
      if (!sectionRow) {
        setSectionMissing(true)
        setLoading(false)
        return
      }

      const sectionRef = sectionRow as SectionRef
      const { data: overviewData, error: overviewError } = await supabase.rpc(
        'student_quiz_overview',
        { p_section_id: sectionRef.id },
      )

      if (!active) return
      if (overviewError) {
        setError('Kuis gagal dimuat. Coba lagi.')
        setLoading(false)
        return
      }

      const overview = overviewData as unknown as Overview
      setCourse(courseRef)
      setSection(sectionRef)

      if (overview.locked || !overview.has_active_quiz || !overview.quiz) {
        setData(overview)
        setLoading(false)
        return
      }

      const { data: detailData, error: detailError } = await supabase.rpc(
        'student_quiz_detail',
        { p_section_id: sectionRef.id },
      )

      if (!active) return
      if (detailError) {
        setError('Soal kuis gagal dimuat. Coba lagi.')
        setLoading(false)
        return
      }

      const quizData = detailData as unknown as QuizData
      setData(quizData)

      if (quizData.passed) {
        const passedAttempt = quizData.attempts.find((attempt) => attempt.passed)
        if (passedAttempt) {
          const { data: reviewData, error: reviewQueryError } =
            await supabase.rpc('student_quiz_attempt_review', {
              p_attempt_id: passedAttempt.id,
            })
          if (!active) return
          if (reviewQueryError) {
            setReviewError(
              reviewQueryError.message ||
                'Pembahasan gagal dimuat. Coba lagi.',
            )
            setReviewAttemptId(passedAttempt.id)
          } else {
            setReview(reviewData as unknown as AttemptReview)
            setReviewAttemptId(passedAttempt.id)
          }
        }
      }

      setLoading(false)
    }

    void load()
    return () => {
      active = false
    }
  }, [userId, slug, sectionId, reloadKey])

  const refreshOverview = async () => {
    if (!section) return
    const { data: updated, error: refreshError } = await supabase.rpc(
      'student_quiz_overview',
      { p_section_id: section.id },
    )
    if (refreshError || !updated) return
    setData((prev) =>
      prev ? { ...prev, ...(updated as unknown as Overview) } : prev,
    )
  }

  const handleRetake = () => {
    setAnswers({})
    setSubmitError('')
    setResult(null)
    setReview(null)
    setReviewError('')
    setReviewAttemptId(null)
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!data?.quiz || submitting) return

    const questions = data.questions ?? []
    if (questions.some((question) => !answers[question.id])) {
      setSubmitError('Jawab semua soal terlebih dahulu.')
      return
    }

    setSubmitting(true)
    setSubmitError('')
    const { data: submitData, error: submitQueryError } = await supabase.rpc(
      'submit_quiz',
      { p_quiz_id: data.quiz.id, p_answers: answers },
    )
    if (submitQueryError) {
      setSubmitting(false)
      setSubmitError(
        submitQueryError.message || 'Jawaban gagal dikirim. Coba lagi.',
      )
      return
    }

    const submitResult = submitData as unknown as SubmitResult
    setResult(submitResult)
    setSubmitting(false)
    await refreshOverview()
    if (submitResult.passed) {
      await loadReview(submitResult.attempt_id)
    }
  }

  if (!profile) return null

  if (loading) {
    return <Spinner label="Memuat kuis…" />
  }

  if (notFound) {
    return (
      <div className="space-y-4">
        <Link
          to="/siswa/kursus"
          className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary-strong hover:underline"
        >
          <ArrowLeft size={16} aria-hidden="true" /> Kursus Saya
        </Link>
        <EmptyState
          title="Kursus tidak ditemukan"
          description="Kursus mungkin belum diterbitkan atau tautan tidak sesuai."
          action={
            <Link
              to="/katalog"
              className="inline-flex min-h-11 items-center justify-center rounded-md bg-primary-strong px-4 text-sm font-medium text-white transition-colors hover:bg-primary"
            >
              Jelajahi katalog
            </Link>
          }
        />
      </div>
    )
  }

  if (lockedCourse) {
    return (
      <div className="space-y-4">
        <Link
          to="/siswa/kursus"
          className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary-strong hover:underline"
        >
          <ArrowLeft size={16} aria-hidden="true" /> Kursus Saya
        </Link>
        <section className="rounded-lg border border-border bg-surface p-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="danger">
              <Lock size={14} className="mr-1" aria-hidden="true" />
              Terkunci
            </Badge>
            {lockedCourse.access_type === 'subscription' && (
              <Badge tone="info">Langganan</Badge>
            )}
          </div>
          <h1 className="mt-3 break-words text-2xl font-semibold text-text">
            {lockedCourse.title}
          </h1>
          <p className="mt-2 max-w-[65ch] text-base text-text-muted">
            {lockedCourse.access_type === 'subscription'
              ? 'Langganan kamu tidak aktif. Kuis ditutup, tetapi progres dan riwayat belajar tetap tersimpan. Perpanjang langganan untuk membuka kembali materi.'
              : 'Kamu belum memiliki akses ke kursus ini. Akses dapat diperoleh melalui pembelian lifetime atau langganan yang sesuai.'}
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link
              to={
                lockedCourse.access_type === 'subscription'
                  ? '/langganan'
                  : '/katalog'
              }
              className="inline-flex min-h-11 items-center justify-center rounded-md bg-primary-strong px-4 text-sm font-medium text-white transition-colors hover:bg-primary"
            >
              {lockedCourse.access_type === 'subscription'
                ? 'Perpanjang langganan'
                : 'Jelajahi katalog'}
            </Link>
            <Link
              to="/siswa/kursus"
              className="inline-flex min-h-11 items-center justify-center rounded-md border border-border bg-surface px-4 text-sm font-medium text-text transition-colors hover:bg-surface-muted/30"
            >
              Kembali ke Kursus Saya
            </Link>
          </div>
        </section>
      </div>
    )
  }

  if (sectionMissing) {
    return (
      <div className="space-y-4">
        <Link
          to="/siswa/kursus"
          className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary-strong hover:underline"
        >
          <ArrowLeft size={16} aria-hidden="true" /> Kursus Saya
        </Link>
        <EmptyState
          title="Modul tidak ditemukan"
          description="Modul mungkin sudah diarsipkan atau tautan tidak sesuai."
          action={
            course ? (
              <Link
                to={`/siswa/kursus/${course.slug}/belajar`}
                className="inline-flex min-h-11 items-center justify-center rounded-md border border-border bg-surface px-4 text-sm font-medium text-primary-strong transition-colors hover:bg-surface-muted/30"
              >
                Kembali ke Ruang Belajar
              </Link>
            ) : undefined
          }
        />
      </div>
    )
  }

  if (error || !course || !section || !data) {
    return (
      <div className="space-y-4">
        <Link
          to="/siswa/kursus"
          className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary-strong hover:underline"
        >
          <ArrowLeft size={16} aria-hidden="true" /> Kursus Saya
        </Link>
        <h1 className="text-2xl font-semibold text-text">Kuis Modul</h1>
        <p role="alert" className="text-sm text-danger">
          {error || 'Kuis tidak tersedia.'}
        </p>
        <Button
          type="button"
          variant="secondary"
          onClick={() => setReloadKey((value) => value + 1)}
        >
          Coba lagi
        </Button>
      </div>
    )
  }

  const backLink = (
    <Link
      to={`/siswa/kursus/${course.slug}/belajar`}
      className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary-strong hover:underline"
    >
      <ArrowLeft size={16} aria-hidden="true" /> Ruang Belajar
    </Link>
  )

  if (data.locked) {
    return (
      <div className="space-y-4">
        {backLink}
        <section className="rounded-lg border border-border bg-surface p-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="warning">
              <Lock size={14} className="mr-1" aria-hidden="true" />
              Kuis terkunci
            </Badge>
            <span className="text-sm text-text-muted">{course.title}</span>
          </div>
          <h1 className="mt-3 break-words text-2xl font-semibold text-text">
            Kuis Modul: {section.title}
          </h1>
          <p className="mt-2 max-w-[65ch] text-base text-text-muted">
            Selesaikan semua video pelajaran pada modul ini terlebih dahulu
            untuk membuka kuis.
          </p>
          <p className="mt-4 flex flex-wrap items-center gap-2 text-sm text-text-muted">
            <Clock size={16} aria-hidden="true" />
            {data.videos_completed} dari {data.videos_total} video selesai
          </p>
          <div className="mt-5">
            <Link
              to={`/siswa/kursus/${course.slug}/belajar`}
              className="inline-flex min-h-11 items-center justify-center rounded-md bg-primary-strong px-4 text-sm font-medium text-white transition-colors hover:bg-primary"
            >
              Kembali ke Ruang Belajar
            </Link>
          </div>
        </section>
      </div>
    )
  }

  if (!data.has_active_quiz || !data.quiz) {
    return (
      <div className="space-y-4">
        {backLink}
        <div>
          <p className="text-sm text-text-muted">{course.title}</p>
          <h1 className="mt-1 break-words text-2xl font-semibold text-text">
            Kuis Modul: {section.title}
          </h1>
        </div>
        <EmptyState
          title="Belum ada kuis aktif"
          description="Guru belum menambahkan kuis untuk modul ini. Kembali ke Ruang Belajar untuk melanjutkan pelajaran."
          action={
            <Link
              to={`/siswa/kursus/${course.slug}/belajar`}
              className="inline-flex min-h-11 items-center justify-center rounded-md border border-border bg-surface px-4 text-sm font-medium text-primary-strong transition-colors hover:bg-surface-muted/30"
            >
              Kembali ke Ruang Belajar
            </Link>
          }
        />
      </div>
    )
  }

  const quiz = data.quiz
  const questions = data.questions ?? []
  const answeredCount = questions.filter(
    (question) => Boolean(answers[question.id]),
  ).length
  const showReview = Boolean(review)
  const showResult = Boolean(result)
  const showForm = !showReview && !showResult

  return (
    <div className="space-y-5">
      {backLink}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm text-text-muted">{course.title}</p>
          <h1 className="mt-1 break-words text-2xl font-semibold text-text">
            {quiz.title}
          </h1>
          <p className="mt-2 text-sm text-text-muted">
            Modul: {section.title}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="info">Nilai lulus {quiz.passing_score}</Badge>
          {data.passed && (
            <Badge tone="success">
              <CheckCircle size={14} className="mr-1" aria-hidden="true" />
              Sudah lulus
            </Badge>
          )}
        </div>
      </div>

      {data.passed && !showResult && !showReview && (
        <div className="rounded-lg border border-success/40 bg-success/5 p-4 text-sm text-text">
          <p className="font-medium text-success">
            Kamu sudah lulus kuis ini.
          </p>
          <p className="mt-1 text-text-muted">
            Skor terbaikmu{' '}
            {data.best_score !== null ? data.best_score : quiz.passing_score}.
            {data.attempts.length > 0 &&
              ' Pilih percobaan di riwayat untuk melihat pembahasan, atau kerjakan lagi untuk mencoba skor lebih baik.'}
          </p>
        </div>
      )}

      {questions.length === 0 ? (
        <EmptyState
          title="Kuis belum memiliki soal"
          description="Guru belum menambahkan soal pada kuis ini. Coba lagi nanti."
          action={
            <Link
              to={`/siswa/kursus/${course.slug}/belajar`}
              className="inline-flex min-h-11 items-center justify-center rounded-md border border-border bg-surface px-4 text-sm font-medium text-primary-strong transition-colors hover:bg-surface-muted/30"
            >
              Kembali ke Ruang Belajar
            </Link>
          }
        />
      ) : (
        <>
          {result && (
            <AttemptResult
              result={result}
              reviewLoading={reviewLoading === result.attempt_id}
              reviewError={reviewError}
              onRetryReview={() => void loadReview(result.attempt_id)}
              onRetake={handleRetake}
            />
          )}

          {!result && data.passed && reviewError && (
            <div
              role="alert"
              className="flex flex-wrap items-center gap-2 rounded-md border border-danger/40 bg-danger/5 p-3 text-sm text-danger"
            >
              <WarningCircle size={18} aria-hidden="true" />
              <span>{reviewError}</span>
              {reviewAttemptId && (
                <button
                  type="button"
                  onClick={() => void loadReview(reviewAttemptId)}
                  className="font-medium text-primary-strong underline"
                >
                  Coba lagi
                </button>
              )}
            </div>
          )}

          {review && (
            <ReviewPanel
              review={review}
              showRetake={!result}
              onRetake={handleRetake}
            />
          )}

          {reviewLoading && !result && (
            <Spinner label="Memuat pembahasan…" />
          )}

          {showForm && (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="rounded-lg border border-border bg-surface p-4">
                <h2 className="text-lg font-semibold text-text">Soal kuis</h2>
                <p className="mt-1 text-sm text-text-muted">
                  Pilih satu jawaban untuk setiap soal, lalu kirim. Kamu dapat
                  mengulang kuis tanpa batas; setiap percobaan disimpan
                  terpisah.
                </p>
              </div>
              <ol className="space-y-4">
                {questions.map((question, index) => (
                  <li key={question.id}>
                    <fieldset className="rounded-lg border border-border bg-surface p-4">
                      <legend className="sr-only">Soal {index + 1}</legend>
                      <p className="break-words text-sm font-semibold leading-relaxed text-text">
                        {index + 1}. {question.question_text}
                      </p>
                      <div className="mt-3 space-y-2">
                        {question.options.map((option) => {
                          const selected = answers[question.id] === option.key
                          return (
                            <label
                              key={option.key}
                              className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-md border px-3 py-2 text-sm transition-colors ${
                                selected
                                  ? 'border-primary-strong bg-primary-strong/10'
                                  : 'border-border hover:bg-surface-muted/20'
                              }`}
                            >
                              <input
                                type="radio"
                                name={`question-${question.id}`}
                                value={option.key}
                                checked={selected}
                                onChange={() =>
                                  setAnswers((prev) => ({
                                    ...prev,
                                    [question.id]: option.key,
                                  }))
                                }
                                className="mt-0.5 size-4 shrink-0 accent-primary-strong"
                              />
                              <span className="min-w-0 break-words text-text">
                                <span className="font-medium">{option.key}.</span>{' '}
                                {option.text}
                              </span>
                            </label>
                          )
                        })}
                      </div>
                    </fieldset>
                  </li>
                ))}
              </ol>
              {submitError && (
                <p role="alert" className="text-sm text-danger">
                  {submitError}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" loading={submitting}>
                  Kirim jawaban
                </Button>
                <span className="text-sm text-text-muted">
                  {answeredCount} dari {questions.length} soal dijawab
                </span>
              </div>
            </form>
          )}
        </>
      )}

      {data.attempts.length > 0 && (
        <section
          aria-labelledby="riwayat-kuis"
          className="rounded-lg border border-border bg-surface p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="riwayat-kuis" className="text-lg font-semibold text-text">
              Riwayat percobaan
            </h2>
            <span className="text-sm text-text-muted">
              {data.attempts.length} percobaan
            </span>
          </div>
          <ul className="mt-3 space-y-2">
            {data.attempts.map((attempt, index) => (
              <li
                key={attempt.id}
                className="flex flex-col gap-3 rounded-md border border-border p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-text">
                    Percobaan {data.attempts.length - index}
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-1 text-xs text-text-muted">
                    <Clock size={14} aria-hidden="true" />
                    {formatDateTime(attempt.submitted_at)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-text">
                    Skor {attempt.score}
                  </span>
                  <Badge tone={attempt.passed ? 'success' : 'danger'}>
                    {attempt.passed ? 'Lulus' : 'Belum lulus'}
                  </Badge>
                  {data.passed && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      loading={reviewLoading === attempt.id}
                      onClick={() => void loadReview(attempt.id)}
                    >
                      Lihat pembahasan
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
