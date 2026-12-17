import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { supabase } from '../../lib/supabase'
import { formatDate, formatRupiah } from '../../lib/format'
import { statusMeta, type CourseStatus } from '../../lib/course-status'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Spinner } from '../../components/ui/Spinner'

type Course = {
  id: string
  title: string
  description: string | null
  status: CourseStatus
  level: string
  access_type: 'lifetime' | 'subscription'
  price: number | null
  published_at: string | null
  updated_at: string
  categories: { name: string } | null
  profiles: { full_name: string | null } | null
}

type Section = {
  id: string
  title: string
  description: string | null
  order_index: number
}

type Lesson = {
  id: string
  section_id: string
  title: string
  video_provider: string | null
  video_asset_id: string | null
  duration_seconds: number
  order_index: number
  is_preview: boolean
}

type QuizQuestion = {
  id: string
  question_text: string
  options: { key: string; text: string }[]
  order_index: number
  correct_option_key: string | null
  explanation: string | null
}

type QuizDetail = {
  quiz: {
    id: string
    title: string
    passing_score: number
    is_active: boolean
  } | null
  questions: QuizQuestion[]
}

type ModerationLog = {
  id: string
  decision: 'approved' | 'rejected' | 'changes_requested'
  notes: string | null
  created_at: string
}

type Decision = ModerationLog['decision']

const levels: Record<string, string> = {
  beginner: 'Pemula',
  intermediate: 'Menengah',
  advanced: 'Lanjutan',
}

const decisionMeta: Record<
  Decision,
  { label: string; tone: 'success' | 'danger' | 'info'; notice: string }
> = {
  approved: { label: 'Disetujui', tone: 'success', notice: 'Kursus disetujui dan diterbitkan.' },
  rejected: { label: 'Ditolak', tone: 'danger', notice: 'Kursus ditolak.' },
  changes_requested: {
    label: 'Minta revisi',
    tone: 'info',
    notice: 'Permintaan revisi dikirim ke Guru.',
  },
}

const decisionOrder: Decision[] = ['approved', 'changes_requested', 'rejected']

function formatDuration(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

export default function AdminCourseReviewPage() {
  const { id: courseId } = useParams()

  const [course, setCourse] = useState<Course | null>(null)
  const [sections, setSections] = useState<Section[]>([])
  const [lessons, setLessons] = useState<Lesson[]>([])
  const [quizBySection, setQuizBySection] = useState<Record<string, QuizDetail>>({})
  const [logs, setLogs] = useState<ModerationLog[]>([])
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [decision, setDecision] = useState<Decision | null>(null)
  const [notes, setNotes] = useState('')
  const [actionError, setActionError] = useState('')
  const [actionNotice, setActionNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    if (!courseId) return
    let active = true

    const load = async () => {
      setLoading(true)
      setLoadError('')

      const { data: courseData, error: courseError } = await supabase
        .from('courses')
        .select(
          'id, title, description, status, level, access_type, price, published_at, updated_at, categories(name), profiles(full_name)',
        )
        .eq('id', courseId)
        .maybeSingle()

      if (!active) return
      if (courseError) {
        setLoadError('Kursus gagal dimuat. Coba lagi.')
        setLoading(false)
        return
      }
      if (!courseData) {
        setNotFound(true)
        setLoading(false)
        return
      }
      const loadedCourse = courseData as unknown as Course
      setCourse(loadedCourse)

      const [sectionRes, logRes] = await Promise.all([
        supabase
          .from('course_sections')
          .select('id, title, description, order_index')
          .eq('course_id', courseId)
          .is('archived_at', null)
          .order('order_index'),
        supabase
          .from('course_moderation_logs')
          .select('id, decision, notes, created_at')
          .eq('course_id', courseId)
          .order('created_at', { ascending: false }),
      ])

      if (!active) return
      if (sectionRes.error || logRes.error) {
        setLoadError('Materi kursus gagal dimuat. Coba lagi.')
        setLoading(false)
        return
      }
      const sectionRows = (sectionRes.data ?? []) as Section[]
      setSections(sectionRows)
      setLogs((logRes.data ?? []) as ModerationLog[])

      if (sectionRows.length === 0) {
        setLessons([])
        setQuizBySection({})
        setLoading(false)
        return
      }

      const [lessonRes, quizRes] = await Promise.all([
        supabase
          .from('lessons')
          .select(
            'id, section_id, title, video_provider, video_asset_id, duration_seconds, order_index, is_preview',
          )
          .in(
            'section_id',
            sectionRows.map((section) => section.id),
          )
          .is('archived_at', null)
          .order('order_index'),
        supabase
          .from('quizzes')
          .select('section_id')
          .in(
            'section_id',
            sectionRows.map((section) => section.id),
          ),
      ])

      if (!active) return
      if (lessonRes.error || quizRes.error) {
        setLoadError('Materi kursus gagal dimuat. Coba lagi.')
        setLoading(false)
        return
      }
      setLessons((lessonRes.data ?? []) as Lesson[])

      const quizSectionIds = new Set(
        ((quizRes.data ?? []) as { section_id: string }[]).map((row) => row.section_id),
      )
      const detailEntries = await Promise.all(
        sectionRows
          .filter((section) => quizSectionIds.has(section.id))
          .map(async (section) => {
            const { data, error } = await supabase.rpc('teacher_quiz_detail', {
              p_section_id: section.id,
            })
            if (error) return [section.id, null] as const
            return [section.id, (data ?? { quiz: null, questions: [] }) as QuizDetail] as const
          }),
      )

      if (!active) return
      const quizMap: Record<string, QuizDetail> = {}
      for (const [sectionId, detail] of detailEntries) {
        if (detail) quizMap[sectionId] = detail
      }
      setQuizBySection(quizMap)
      setLoading(false)
    }

    void load()
    return () => {
      active = false
    }
  }, [courseId, refreshKey])

  const submitDecision = async () => {
    if (!courseId || !decision) return
    setActionError('')
    const trimmed = notes.trim()
    if (decision !== 'approved' && !trimmed) {
      setActionError('Catatan wajib diisi untuk penolakan atau permintaan revisi.')
      return
    }
    setSaving(true)
    const { error: rpcError } = await supabase.rpc('review_course', {
      p_course_id: courseId,
      p_decision: decision,
      p_notes: decision === 'approved' ? null : trimmed,
    })
    setSaving(false)
    if (rpcError) {
      setActionError(rpcError.message || 'Keputusan gagal disimpan. Coba lagi.')
      return
    }
    setActionNotice(decisionMeta[decision].notice)
    setDecision(null)
    setNotes('')
    setRefreshKey((key) => key + 1)
  }

  if (loading) {
    return <Spinner label="Memuat detail review…" />
  }

  if (notFound) {
    return (
      <div className="space-y-4">
        <Link
          to="/admin/review"
          className="text-sm font-medium text-primary-strong hover:underline"
        >
          ← Kembali ke antrean
        </Link>
        <EmptyState
          title="Kursus tidak ditemukan"
          description="Kursus yang kamu cari tidak tersedia."
        />
      </div>
    )
  }

  if (loadError || !course) {
    return (
      <div className="space-y-4">
        <Link
          to="/admin/review"
          className="text-sm font-medium text-primary-strong hover:underline"
        >
          ← Kembali ke antrean
        </Link>
        <p role="alert" className="text-sm text-danger">
          {loadError || 'Kursus gagal dimuat. Coba lagi.'}
        </p>
        <Button variant="secondary" onClick={() => window.location.reload()}>
          Muat ulang
        </Button>
      </div>
    )
  }

  const canReview = course.status === 'pending_review'

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Link
          to="/admin/review"
          className="text-sm font-medium text-primary-strong hover:underline"
        >
          ← Kembali ke antrean
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold text-text">{course.title}</h1>
            <p className="mt-1 text-sm text-text-muted">
              {course.profiles?.full_name ?? 'Tanpa nama'} ·{' '}
              {course.categories?.name ?? 'Tanpa kategori'} · diperbarui{' '}
              {formatDate(course.updated_at)}
            </p>
          </div>
          <Badge tone={statusMeta[course.status].tone}>
            {statusMeta[course.status].label}
          </Badge>
        </div>
      </div>

      {actionNotice && (
        <p
          role="status"
          className="rounded-md border border-success/30 bg-success/10 px-4 py-3 text-sm text-success"
        >
          {actionNotice}
        </p>
      )}

      <section className="space-y-3 rounded-lg border border-border bg-surface p-4">
        <h2 className="text-base font-semibold text-text">Informasi kursus</h2>
        {course.description && (
          <p className="whitespace-pre-line text-sm text-text-muted">
            {course.description}
          </p>
        )}
        <dl className="grid gap-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-text-muted">Harga</dt>
            <dd className="font-medium text-text">
              {course.access_type === 'lifetime'
                ? formatRupiah(course.price ?? 0)
                : 'Langganan'}
            </dd>
          </div>
          <div>
            <dt className="text-text-muted">Level</dt>
            <dd className="font-medium text-text">
              {levels[course.level] ?? course.level}
            </dd>
          </div>
          <div>
            <dt className="text-text-muted">Terbit</dt>
            <dd className="font-medium text-text">
              {course.published_at ? formatDate(course.published_at) : '—'}
            </dd>
          </div>
        </dl>
      </section>

      {canReview && (
        <section className="space-y-3 rounded-lg border border-border bg-surface p-4">
          <h2 className="text-base font-semibold text-text">Keputusan review</h2>
          {actionError && (
            <p role="alert" className="text-sm text-danger">
              {actionError}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {decisionOrder.map((item) => (
              <Button
                key={item}
                size="sm"
                variant={
                  item === 'approved'
                    ? 'primary'
                    : item === 'rejected'
                      ? 'danger'
                      : 'secondary'
                }
                onClick={() => {
                  setDecision(item)
                  setActionError('')
                  setNotes('')
                }}
              >
                {decisionMeta[item].label}
              </Button>
            ))}
          </div>

          {decision && (
            <div className="space-y-3 rounded-md border border-border p-3">
              {decision === 'approved' ? (
                <p className="text-sm text-text">
                  Setujui kursus ini dan terbitkan di katalog?
                </p>
              ) : (
                <label htmlFor="catatan-review" className="block">
                  <span className="mb-1 block text-sm font-medium text-text">
                    {decision === 'rejected'
                      ? 'Alasan penolakan (wajib)'
                      : 'Catatan revisi (wajib)'}
                  </span>
                  <textarea
                    id="catatan-review"
                    rows={3}
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    className="w-full rounded-md border border-border bg-surface px-3 py-2 text-base text-text outline-none transition-colors focus:border-primary-strong"
                  />
                </label>
              )}
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant={decision === 'rejected' ? 'danger' : 'primary'}
                  disabled={saving}
                  onClick={() => void submitDecision()}
                >
                  {saving
                    ? 'Menyimpan…'
                    : decision === 'approved'
                      ? 'Ya, setujui'
                      : decision === 'rejected'
                        ? 'Ya, tolak'
                        : 'Kirim permintaan revisi'}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={saving}
                  onClick={() => {
                    setDecision(null)
                    setNotes('')
                    setActionError('')
                  }}
                >
                  Batal
                </Button>
              </div>
            </div>
          )}
        </section>
      )}

      <section className="space-y-4">
        <h2 className="text-base font-semibold text-text">Silabus</h2>
        {sections.length === 0 ? (
          <EmptyState
            title="Belum ada materi"
            description="Guru belum menambahkan modul untuk kursus ini."
          />
        ) : (
          sections.map((section, index) => {
            const sectionLessons = lessons.filter(
              (lesson) => lesson.section_id === section.id,
            )
            const quizDetail = quizBySection[section.id]
            return (
              <div
                key={section.id}
                className="space-y-3 rounded-lg border border-border bg-surface p-4"
              >
                <div>
                  <h3 className="font-medium text-text">
                    Modul {index + 1}: {section.title}
                  </h3>
                  {section.description && (
                    <p className="mt-1 text-sm text-text-muted">
                      {section.description}
                    </p>
                  )}
                </div>

                {sectionLessons.length === 0 ? (
                  <p className="text-sm text-text-muted">Belum ada pelajaran.</p>
                ) : (
                  <ul className="space-y-2">
                    {sectionLessons.map((lesson) => (
                      <li
                        key={lesson.id}
                        className="rounded-md border border-border p-3 text-sm"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-text">
                            {lesson.title}
                          </span>
                          <span className="text-text-muted">
                            {formatDuration(lesson.duration_seconds)}
                          </span>
                          {lesson.is_preview && (
                            <Badge tone="info">Pratinjau</Badge>
                          )}
                        </div>
                        <p className="mt-1 text-text-muted">
                          Video: {lesson.video_provider ?? '—'} ·{' '}
                          {lesson.video_asset_id ?? 'Belum ada aset'}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}

                {quizDetail?.quiz && (
                  <div className="space-y-2 rounded-md border border-border p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-medium text-text">
                        Kuis: {quizDetail.quiz.title}
                      </p>
                      <span className="text-xs text-text-muted">
                        Nilai lulus {quizDetail.quiz.passing_score}
                      </span>
                      {!quizDetail.quiz.is_active && (
                        <Badge tone="neutral">Nonaktif</Badge>
                      )}
                    </div>
                    {quizDetail.questions.length === 0 ? (
                      <p className="text-sm text-text-muted">Belum ada soal.</p>
                    ) : (
                      <ol className="space-y-3">
                        {quizDetail.questions.map((question, questionIndex) => (
                          <li key={question.id} className="space-y-1 text-sm">
                            <p className="font-medium text-text">
                              {questionIndex + 1}. {question.question_text}
                            </p>
                            <ul className="space-y-1">
                              {question.options.map((option) => {
                                const isCorrect =
                                  option.key === question.correct_option_key
                                return (
                                  <li
                                    key={option.key}
                                    className={
                                      isCorrect
                                        ? 'text-success'
                                        : 'text-text-muted'
                                    }
                                  >
                                    {option.key}. {option.text}
                                    {isCorrect && ' ✓'}
                                  </li>
                                )
                              })}
                            </ul>
                            {question.explanation && (
                              <p className="text-xs text-text-muted">
                                Pembahasan: {question.explanation}
                              </p>
                            )}
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                )}
              </div>
            )
          })
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-semibold text-text">
          Riwayat keputusan
        </h2>
        {logs.length === 0 ? (
          <p className="text-sm text-text-muted">Belum ada keputusan review.</p>
        ) : (
          <ul className="space-y-2">
            {logs.map((log) => (
              <li
                key={log.id}
                className="rounded-lg border border-border bg-surface p-3 text-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge tone={decisionMeta[log.decision].tone}>
                    {decisionMeta[log.decision].label}
                  </Badge>
                  <span className="text-xs text-text-muted">
                    {formatDate(log.created_at)}
                  </span>
                </div>
                {log.notes && (
                  <p className="mt-2 whitespace-pre-line text-text">
                    {log.notes}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
