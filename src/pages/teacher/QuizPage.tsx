import { useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import { ArrowDown, ArrowUp, Plus } from '@phosphor-icons/react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Input } from '../../components/ui/Input'
import { Spinner } from '../../components/ui/Spinner'

type Section = {
  id: string
  title: string
  order_index: number
}

type QuizSummary = {
  id: string
  section_id: string
  title: string
  passing_score: number
  is_active: boolean
}

type QuizOption = { key: string; text: string }

type QuizQuestion = {
  id: string
  question_text: string
  options: QuizOption[]
  order_index: number
  correct_option_key: string | null
  explanation: string | null
}

type QuizDetail = {
  quiz: QuizSummary | null
  questions: QuizQuestion[]
}

type MetaForm = {
  title: string
  passing: string
  active: boolean
}

type QuestionForm = {
  id?: string
  orderIndex?: number
  text: string
  options: { id: string; text: string }[]
  correctId: string
  explanation: string
}

const letter = (index: number) => String.fromCharCode(65 + index)

const uid = () => Math.random().toString(36).slice(2)

function blankQuestion(): QuestionForm {
  return {
    text: '',
    options: [
      { id: uid(), text: '' },
      { id: uid(), text: '' },
    ],
    correctId: '',
    explanation: '',
  }
}

function questionToForm(question: QuizQuestion): QuestionForm {
  return {
    id: question.id,
    orderIndex: question.order_index,
    text: question.question_text,
    options: (question.options ?? []).map((option) => ({
      id: option.key,
      text: option.text,
    })),
    correctId: question.correct_option_key ?? '',
    explanation: question.explanation ?? '',
  }
}

export default function QuizPage() {
  const { profile } = useAuth()
  const { id: courseId } = useParams()

  const [courseTitle, setCourseTitle] = useState('')
  const [sections, setSections] = useState<Section[]>([])
  const [quizzes, setQuizzes] = useState<QuizSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  const [openSectionId, setOpenSectionId] = useState<string | null>(null)
  const [detail, setDetail] = useState<QuizDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [metaForm, setMetaForm] = useState<MetaForm | null>(null)
  const [questionForm, setQuestionForm] = useState<QuestionForm | null>(null)

  useEffect(() => {
    if (!profile || !courseId) return
    let active = true

    const load = async () => {
      const { data: course, error: courseError } = await supabase
        .from('courses')
        .select('id, title')
        .eq('id', courseId)
        .eq('teacher_id', profile.id)
        .maybeSingle()

      if (!active) return
      if (courseError) {
        setLoadError('Kursus gagal dimuat. Coba lagi.')
        setLoading(false)
        return
      }
      if (!course) {
        setNotFound(true)
        setLoading(false)
        return
      }
      setCourseTitle(course.title)

      const { data: sectionData, error: sectionError } = await supabase
        .from('course_sections')
        .select('id, title, order_index')
        .eq('course_id', courseId)
        .is('archived_at', null)
        .order('order_index')

      if (!active) return
      if (sectionError) {
        setLoadError('Modul gagal dimuat. Coba lagi.')
        setLoading(false)
        return
      }
      const rows = (sectionData ?? []) as Section[]
      setSections(rows)

      if (rows.length === 0) {
        setQuizzes([])
        setLoading(false)
        return
      }

      const { data: quizData, error: quizError } = await supabase
        .from('quizzes')
        .select('id, section_id, title, passing_score, is_active')
        .in(
          'section_id',
          rows.map((section) => section.id),
        )

      if (!active) return
      if (quizError) {
        setLoadError('Kuis gagal dimuat. Coba lagi.')
        setLoading(false)
        return
      }
      setQuizzes((quizData ?? []) as QuizSummary[])
      setLoading(false)
    }

    void load()
    return () => {
      active = false
    }
  }, [profile, courseId, refreshKey])

  const quizOf = (sectionId: string) =>
    quizzes.find((quiz) => quiz.section_id === sectionId) ?? null

  const loadDetail = async (sectionId: string, sectionTitle: string) => {
    setDetailLoading(true)
    setError('')
    const { data, error: rpcError } = await supabase.rpc('teacher_quiz_detail', {
      p_section_id: sectionId,
    })
    setDetailLoading(false)
    if (rpcError) {
      setError(rpcError.message || 'Kuis gagal dimuat. Coba lagi.')
      return
    }
    const result = (data ?? { quiz: null }) as Partial<QuizDetail>
    const quiz = result.quiz ?? null
    setDetail({ quiz, questions: (result.questions ?? []) as QuizQuestion[] })
    setMetaForm(
      quiz
        ? {
            title: quiz.title,
            passing: String(quiz.passing_score),
            active: quiz.is_active,
          }
        : { title: `Kuis ${sectionTitle}`, passing: '70', active: false },
    )
  }

  const openQuiz = async (section: Section) => {
    if (openSectionId === section.id) {
      setOpenSectionId(null)
      setDetail(null)
      setMetaForm(null)
      setQuestionForm(null)
      return
    }
    setOpenSectionId(section.id)
    setDetail(null)
    setQuestionForm(null)
    await loadDetail(section.id, section.title)
  }

  const submitMeta = async (event: FormEvent) => {
    event.preventDefault()
    if (!metaForm || !openSectionId || saving) return
    const title = metaForm.title.trim()
    const passing = Number.parseInt(metaForm.passing || '0', 10)
    if (!title) {
      setError('Judul kuis wajib diisi.')
      return
    }
    if (Number.isNaN(passing) || passing < 0 || passing > 100) {
      setError('Skor kelulusan harus 0-100.')
      return
    }
    const section = sections.find((item) => item.id === openSectionId)
    if (!section) return

    setSaving(true)
    setError('')
    const { error: rpcError } = await supabase.rpc('save_quiz', {
      p_section_id: openSectionId,
      p_title: title,
      p_passing_score: passing,
      p_is_active: metaForm.active,
    })
    setSaving(false)
    if (rpcError) {
      setError(rpcError.message || 'Kuis gagal disimpan. Coba lagi.')
      return
    }
    setRefreshKey((key) => key + 1)
    await loadDetail(openSectionId, section.title)
  }

  const submitQuestion = async (event: FormEvent) => {
    event.preventDefault()
    if (!questionForm || !detail?.quiz || saving) return
    const text = questionForm.text.trim()
    if (!text) {
      setError('Teks soal wajib diisi.')
      return
    }
    if (questionForm.options.some((option) => !option.text.trim())) {
      setError('Semua pilihan jawaban wajib diisi.')
      return
    }
    if (questionForm.options.length < 2) {
      setError('Isi minimal dua pilihan jawaban.')
      return
    }
    const correctIndex = questionForm.options.findIndex(
      (option) => option.id === questionForm.correctId,
    )
    if (correctIndex < 0) {
      setError('Pilih salah satu jawaban benar.')
      return
    }

    setSaving(true)
    setError('')
    const { error: rpcError } = await supabase.rpc('save_quiz_question', {
      p_quiz_id: detail.quiz.id,
      p_question_id: questionForm.id ?? null,
      p_question_text: text,
      p_options: questionForm.options.map((option, index) => ({
        key: letter(index),
        text: option.text.trim(),
      })),
      p_correct_key: letter(correctIndex),
      p_explanation: questionForm.explanation.trim() || null,
      p_order_index: questionForm.orderIndex ?? null,
    })
    setSaving(false)
    if (rpcError) {
      setError(rpcError.message || 'Soal gagal disimpan. Coba lagi.')
      return
    }
    setQuestionForm(null)
    const section = sections.find((item) => item.id === openSectionId)
    if (section) await loadDetail(section.id, section.title)
  }

  const moveQuestion = async (question: QuizQuestion, direction: -1 | 1) => {
    if (!detail) return
    const questions = [...detail.questions].sort(
      (a, b) => a.order_index - b.order_index,
    )
    const index = questions.findIndex((item) => item.id === question.id)
    const neighbor = questions[index + direction]
    if (!neighbor) return
    setSaving(true)
    await supabase
      .from('quiz_questions')
      .update({ order_index: neighbor.order_index })
      .eq('id', question.id)
    await supabase
      .from('quiz_questions')
      .update({ order_index: question.order_index })
      .eq('id', neighbor.id)
    setSaving(false)
    const section = sections.find((item) => item.id === openSectionId)
    if (section) await loadDetail(section.id, section.title)
  }

  const deleteQuestion = async (question: QuizQuestion) => {
    if (
      !window.confirm(`Hapus soal "${question.question_text}"?`) ||
      saving
    ) {
      return
    }
    setSaving(true)
    const { error: rpcError } = await supabase.rpc('delete_quiz_question', {
      p_question_id: question.id,
    })
    setSaving(false)
    if (rpcError) {
      setError(rpcError.message || 'Soal gagal dihapus. Coba lagi.')
      return
    }
    const section = sections.find((item) => item.id === openSectionId)
    if (section) await loadDetail(section.id, section.title)
  }

  const moveOption = (index: number, direction: -1 | 1) => {
    setQuestionForm((prev) => {
      if (!prev) return prev
      const target = index + direction
      if (target < 0 || target >= prev.options.length) return prev
      const options = [...prev.options]
      ;[options[index], options[target]] = [options[target], options[index]]
      return { ...prev, options }
    })
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-semibold text-text">Kuis</h1>
        <Spinner label="Memuat kuis…" />
      </div>
    )
  }

  if (notFound) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-semibold text-text">Kuis</h1>
        <EmptyState
          title="Kursus tidak ditemukan"
          description="Kursus ini tidak ada atau bukan milikmu."
          action={
            <Link
              to="/guru/kursus"
              className="font-medium text-primary-strong hover:underline"
            >
              Kembali ke daftar kursus
            </Link>
          }
        />
      </div>
    )
  }

  if (loadError) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-semibold text-text">Kuis</h1>
        <p role="alert" className="text-sm text-danger">
          {loadError}
        </p>
      </div>
    )
  }

  const sortedQuestions = detail
    ? [...detail.questions].sort((a, b) => a.order_index - b.order_index)
    : []

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold text-text">Kuis</h1>
          <p className="mt-1 text-sm text-text-muted">{courseTitle}</p>
        </div>
        <div className="flex flex-wrap gap-3 text-sm">
          <Link
            to={`/guru/kursus/${courseId}/kurikulum`}
            className="font-medium text-primary-strong hover:underline"
          >
            Kembali ke kurikulum
          </Link>
          <Link
            to={`/guru/kursus/${courseId}/edit`}
            className="font-medium text-primary-strong hover:underline"
          >
            Edit detail kursus
          </Link>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      {sections.length === 0 ? (
        <EmptyState
          title="Belum ada modul"
          description="Tambahkan modul di halaman kurikulum sebelum membuat kuis."
          action={
            <Link
              to={`/guru/kursus/${courseId}/kurikulum`}
              className="font-medium text-primary-strong hover:underline"
            >
              Atur kurikulum
            </Link>
          }
        />
      ) : (
        <ol className="space-y-4">
          {sections.map((section) => {
            const quiz = quizOf(section.id)
            const isOpen = openSectionId === section.id
            return (
              <li
                key={section.id}
                className="rounded-lg border border-border bg-surface p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-medium text-text">{section.title}</h2>
                    {quiz ? (
                      <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-text-muted">
                        {quiz.title}
                        <Badge tone={quiz.is_active ? 'success' : 'neutral'}>
                          {quiz.is_active ? 'Aktif' : 'Nonaktif'}
                        </Badge>
                        <span>· skor lulus {quiz.passing_score}</span>
                      </p>
                    ) : (
                      <p className="mt-1 text-sm text-text-muted">
                        Belum ada kuis.
                      </p>
                    )}
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void openQuiz(section)}
                  >
                    {isOpen ? 'Tutup' : quiz ? 'Atur kuis' : 'Buat kuis'}
                  </Button>
                </div>

                {isOpen && (
                  <div className="mt-4 space-y-4 border-t border-border pt-4">
                    {detailLoading || !metaForm ? (
                      <Spinner label="Memuat kuis…" />
                    ) : (
                      <>
                        <form
                          onSubmit={submitMeta}
                          className="space-y-3"
                          noValidate
                        >
                          <h3 className="font-medium text-text">
                            {detail?.quiz ? 'Pengaturan kuis' : 'Kuis baru'}
                          </h3>
                          <Input
                            label="Judul kuis"
                            type="text"
                            required
                            maxLength={120}
                            disabled={saving}
                            value={metaForm.title}
                            onChange={(event) =>
                              setMetaForm((prev) =>
                                prev
                                  ? { ...prev, title: event.target.value }
                                  : prev,
                              )
                            }
                          />
                          <Input
                            label="Skor kelulusan (0-100)"
                            type="number"
                            min={0}
                            max={100}
                            required
                            disabled={saving}
                            value={metaForm.passing}
                            onChange={(event) =>
                              setMetaForm((prev) =>
                                prev
                                  ? { ...prev, passing: event.target.value }
                                  : prev,
                              )
                            }
                          />
                          <label className="flex items-center gap-2 text-sm text-text">
                            <input
                              type="checkbox"
                              checked={metaForm.active}
                              disabled={saving}
                              onChange={(event) =>
                                setMetaForm((prev) =>
                                  prev
                                    ? { ...prev, active: event.target.checked }
                                    : prev,
                                )
                              }
                              className="h-4 w-4 rounded border-border"
                            />
                            Kuis aktif
                          </label>
                          <p className="text-sm text-text-muted">
                            Kuis harus memiliki minimal satu soal sebelum dapat
                            diaktifkan.
                          </p>
                          <Button type="submit" loading={saving}>
                            Simpan kuis
                          </Button>
                        </form>

                        {detail?.quiz && (
                          <div className="space-y-3">
                            <h3 className="font-medium text-text">Daftar soal</h3>
                            {sortedQuestions.length === 0 ? (
                              <p className="text-sm text-text-muted">
                                Belum ada soal.
                              </p>
                            ) : (
                              <ul className="space-y-2">
                                {sortedQuestions.map((question, index) => (
                                  <li
                                    key={question.id}
                                    className="rounded-md border border-border bg-surface-muted/20 p-3"
                                  >
                                    <div className="flex flex-wrap items-start justify-between gap-3">
                                      <div className="min-w-0">
                                        <p className="font-medium text-text">
                                          {index + 1}. {question.question_text}
                                        </p>
                                        <p className="mt-1 text-sm text-text-muted">
                                          {(question.options ?? [])
                                            .map(
                                              (option) =>
                                                `${option.key}. ${option.text}`,
                                            )
                                            .join(' · ')}
                                        </p>
                                        <p className="mt-1 text-sm text-text-muted">
                                          Jawaban benar:{' '}
                                          {question.correct_option_key ?? '-'}
                                          {question.explanation &&
                                            ` · ${question.explanation}`}
                                        </p>
                                      </div>
                                      <div className="flex flex-wrap items-center gap-2 text-sm">
                                        <button
                                          type="button"
                                          disabled={index === 0 || saving}
                                          onClick={() =>
                                            void moveQuestion(question, -1)
                                          }
                                          aria-label={`Naikkan soal ${index + 1}`}
                                          className="rounded-md border border-border p-1.5 text-text-muted hover:text-text disabled:opacity-40"
                                        >
                                          <ArrowUp size={16} aria-hidden="true" />
                                        </button>
                                        <button
                                          type="button"
                                          disabled={
                                            index ===
                                              sortedQuestions.length - 1 ||
                                            saving
                                          }
                                          onClick={() =>
                                            void moveQuestion(question, 1)
                                          }
                                          aria-label={`Turunkan soal ${index + 1}`}
                                          className="rounded-md border border-border p-1.5 text-text-muted hover:text-text disabled:opacity-40"
                                        >
                                          <ArrowDown
                                            size={16}
                                            aria-hidden="true"
                                          />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setQuestionForm(
                                              questionToForm(question),
                                            )
                                            setError('')
                                          }}
                                          className="font-medium text-primary-strong hover:underline"
                                        >
                                          Edit
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            void deleteQuestion(question)
                                          }
                                          className="font-medium text-text-muted hover:text-danger"
                                        >
                                          Hapus
                                        </button>
                                      </div>
                                    </div>
                                  </li>
                                ))}
                              </ul>
                            )}

                            {questionForm ? (
                              <form
                                onSubmit={submitQuestion}
                                className="space-y-3 rounded-md border border-border p-4"
                                noValidate
                              >
                                <h4 className="font-medium text-text">
                                  {questionForm.id ? 'Edit soal' : 'Soal baru'}
                                </h4>
                                <label htmlFor="soal-teks" className="block">
                                  <span className="mb-1 block text-sm font-medium text-text">
                                    Teks soal
                                  </span>
                                  <textarea
                                    id="soal-teks"
                                    rows={3}
                                    required
                                    disabled={saving}
                                    value={questionForm.text}
                                    onChange={(event) =>
                                      setQuestionForm((prev) =>
                                        prev
                                          ? { ...prev, text: event.target.value }
                                          : prev,
                                      )
                                    }
                                    className="w-full rounded-md border border-border bg-surface px-3 py-2 text-base text-text outline-none transition-colors focus:border-primary-strong"
                                  />
                                </label>

                                <div className="space-y-2">
                                  <p className="text-sm font-medium text-text">
                                    Pilihan jawaban
                                  </p>
                                  {questionForm.options.map((option, index) => (
                                    <div
                                      key={option.id}
                                      className="flex items-end gap-2"
                                    >
                                      <div className="flex-1">
                                        <Input
                                          label={`Pilihan ${letter(index)}`}
                                          type="text"
                                          required
                                          disabled={saving}
                                          value={option.text}
                                          onChange={(event) =>
                                            setQuestionForm((prev) => {
                                              if (!prev) return prev
                                              const options = prev.options.map(
                                                (item) =>
                                                  item.id === option.id
                                                    ? {
                                                        ...item,
                                                        text: event.target.value,
                                                      }
                                                    : item,
                                              )
                                              return { ...prev, options }
                                            })
                                          }
                                        />
                                      </div>
                                      <label className="flex h-11 items-center gap-1 text-sm text-text">
                                        <input
                                          type="radio"
                                          name="jawaban-benar"
                                          checked={
                                            questionForm.correctId === option.id
                                          }
                                          disabled={saving}
                                          onChange={() =>
                                            setQuestionForm((prev) =>
                                              prev
                                                ? {
                                                    ...prev,
                                                    correctId: option.id,
                                                  }
                                                : prev,
                                            )
                                          }
                                          className="h-4 w-4"
                                        />
                                        Benar
                                      </label>
                                      <button
                                        type="button"
                                        disabled={index === 0 || saving}
                                        onClick={() => moveOption(index, -1)}
                                        aria-label={`Naikkan pilihan ${letter(index)}`}
                                        className="rounded-md border border-border p-1.5 text-text-muted hover:text-text disabled:opacity-40"
                                      >
                                        <ArrowUp size={16} aria-hidden="true" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={
                                          index ===
                                            questionForm.options.length - 1 ||
                                          saving
                                        }
                                        onClick={() => moveOption(index, 1)}
                                        aria-label={`Turunkan pilihan ${letter(index)}`}
                                        className="rounded-md border border-border p-1.5 text-text-muted hover:text-text disabled:opacity-40"
                                      >
                                        <ArrowDown size={16} aria-hidden="true" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={
                                          questionForm.options.length <= 2 ||
                                          saving
                                        }
                                        onClick={() =>
                                          setQuestionForm((prev) => {
                                            if (!prev) return prev
                                            return {
                                              ...prev,
                                              options: prev.options.filter(
                                                (item) => item.id !== option.id,
                                              ),
                                            }
                                          })
                                        }
                                        aria-label={`Hapus pilihan ${letter(index)}`}
                                        className="rounded-md border border-border px-2 py-1.5 text-sm text-text-muted hover:text-danger disabled:opacity-40"
                                      >
                                        Hapus
                                      </button>
                                    </div>
                                  ))}
                                  <Button
                                    type="button"
                                    variant="secondary"
                                    size="sm"
                                    disabled={saving}
                                    onClick={() =>
                                      setQuestionForm((prev) =>
                                        prev
                                          ? {
                                              ...prev,
                                              options: [
                                                ...prev.options,
                                                { id: uid(), text: '' },
                                              ],
                                            }
                                          : prev,
                                      )
                                    }
                                  >
                                    <Plus size={16} aria-hidden="true" />{' '}
                                    Tambah pilihan
                                  </Button>
                                </div>

                                <label
                                  htmlFor="soal-pembahasan"
                                  className="block"
                                >
                                  <span className="mb-1 block text-sm font-medium text-text">
                                    Pembahasan (opsional)
                                  </span>
                                  <textarea
                                    id="soal-pembahasan"
                                    rows={2}
                                    disabled={saving}
                                    value={questionForm.explanation}
                                    onChange={(event) =>
                                      setQuestionForm((prev) =>
                                        prev
                                          ? {
                                              ...prev,
                                              explanation: event.target.value,
                                            }
                                          : prev,
                                      )
                                    }
                                    className="w-full rounded-md border border-border bg-surface px-3 py-2 text-base text-text outline-none transition-colors focus:border-primary-strong"
                                  />
                                </label>

                                <div className="flex gap-3">
                                  <Button type="submit" loading={saving}>
                                    Simpan soal
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="secondary"
                                    onClick={() => {
                                      setQuestionForm(null)
                                      setError('')
                                    }}
                                  >
                                    Batal
                                  </Button>
                                </div>
                              </form>
                            ) : (
                              <Button
                                variant="secondary"
                                onClick={() => {
                                  setQuestionForm(blankQuestion())
                                  setError('')
                                }}
                              >
                                <Plus size={16} aria-hidden="true" /> Tambah
                                soal
                              </Button>
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ol>
      )}
    </div>
  )
}
