import { useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import { ArrowDown, ArrowUp, Plus } from '@phosphor-icons/react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Input } from '../../components/ui/Input'
import { Spinner } from '../../components/ui/Spinner'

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
  description: string | null
  video_provider: string | null
  video_asset_id: string | null
  duration_seconds: number
  order_index: number
  is_preview: boolean
}

type SectionForm = {
  mode: 'add' | 'edit'
  id?: string
  title: string
  description: string
}

type LessonForm = {
  mode: 'add' | 'edit'
  id?: string
  sectionId: string
  title: string
  description: string
  provider: string
  assetId: string
  minutes: string
  seconds: string
  isPreview: boolean
}

const PROVIDERS = ['youtube', 'vimeo', 'lainnya']

function formatDuration(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

export default function CurriculumPage() {
  const { profile } = useAuth()
  const { id: courseId } = useParams()

  const [courseTitle, setCourseTitle] = useState('')
  const [sections, setSections] = useState<Section[]>([])
  const [lessons, setLessons] = useState<Lesson[]>([])
  const [progressLessonIds, setProgressLessonIds] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [sectionForm, setSectionForm] = useState<SectionForm | null>(null)
  const [lessonForm, setLessonForm] = useState<LessonForm | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)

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
        .select('id, title, description, order_index')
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
        setLessons([])
        setProgressLessonIds(new Set())
        setLoading(false)
        return
      }

      const { data: lessonData, error: lessonError } = await supabase
        .from('lessons')
        .select(
          'id, section_id, title, description, video_provider, video_asset_id, duration_seconds, order_index, is_preview',
        )
        .in(
          'section_id',
          rows.map((section) => section.id),
        )
        .is('archived_at', null)
        .order('order_index')

      if (!active) return
      if (lessonError) {
        setLoadError('Pelajaran gagal dimuat. Coba lagi.')
        setLoading(false)
        return
      }
      const lessonRows = (lessonData ?? []) as Lesson[]
      setLessons(lessonRows)

      if (lessonRows.length > 0) {
        const { data: progressData } = await supabase.rpc(
          'course_lesson_progress_counts',
          { p_course_id: courseId },
        )
        if (!active) return
        setProgressLessonIds(
          new Set(
            ((progressData ?? []) as { lesson_id: string }[]).map(
              (row) => row.lesson_id,
            ),
          ),
        )
      } else {
        setProgressLessonIds(new Set())
      }

      setLoading(false)
    }

    void load()
    return () => {
      active = false
    }
  }, [profile, courseId, refreshKey])

  const lessonsOf = (sectionId: string) =>
    lessons
      .filter((lesson) => lesson.section_id === sectionId)
      .sort((a, b) => a.order_index - b.order_index)

  const submitSection = async (event: FormEvent) => {
    event.preventDefault()
    if (!sectionForm || !courseId || saving) return
    const title = sectionForm.title.trim()
    if (!title) {
      setError('Judul modul wajib diisi.')
      return
    }
    setSaving(true)
    setError('')
    try {
      if (sectionForm.mode === 'edit' && sectionForm.id) {
        const { error: updateError } = await supabase
          .from('course_sections')
          .update({ title, description: sectionForm.description.trim() || null })
          .eq('id', sectionForm.id)
        if (updateError) {
          setError('Modul gagal disimpan. Coba lagi.')
          return
        }
      } else {
        const nextOrder =
          sections.length > 0
            ? Math.max(...sections.map((section) => section.order_index)) + 1
            : 0
        const { error: insertError } = await supabase
          .from('course_sections')
          .insert({
            course_id: courseId,
            title,
            description: sectionForm.description.trim() || null,
            order_index: nextOrder,
          })
        if (insertError) {
          setError('Modul gagal dibuat. Coba lagi.')
          return
        }
      }
      setSectionForm(null)
      setRefreshKey((key) => key + 1)
    } catch {
      setError('Tidak dapat terhubung ke server. Coba lagi.')
    } finally {
      setSaving(false)
    }
  }

  const submitLesson = async (event: FormEvent) => {
    event.preventDefault()
    if (!lessonForm || saving) return
    const title = lessonForm.title.trim()
    const minutes = Number.parseInt(lessonForm.minutes || '0', 10)
    const seconds = Number.parseInt(lessonForm.seconds || '0', 10)
    const durationSeconds = minutes * 60 + seconds

    if (!title) {
      setError('Judul pelajaran wajib diisi.')
      return
    }
    if (durationSeconds <= 0) {
      setError('Durasi pelajaran wajib lebih dari 0.')
      return
    }
    if (!lessonForm.assetId.trim()) {
      setError('ID aset video wajib diisi.')
      return
    }

    setSaving(true)
    setError('')
    try {
      const payload = {
        title,
        description: lessonForm.description.trim() || null,
        video_provider: lessonForm.provider,
        video_asset_id: lessonForm.assetId.trim(),
        duration_seconds: durationSeconds,
        is_preview: lessonForm.isPreview,
      }
      if (lessonForm.mode === 'edit' && lessonForm.id) {
        const { error: updateError } = await supabase
          .from('lessons')
          .update(payload)
          .eq('id', lessonForm.id)
        if (updateError) {
          setError('Pelajaran gagal disimpan. Coba lagi.')
          return
        }
      } else {
        const siblings = lessonsOf(lessonForm.sectionId)
        const nextOrder =
          siblings.length > 0
            ? Math.max(...siblings.map((lesson) => lesson.order_index)) + 1
            : 0
        const { error: insertError } = await supabase.from('lessons').insert({
          ...payload,
          section_id: lessonForm.sectionId,
          order_index: nextOrder,
        })
        if (insertError) {
          setError('Pelajaran gagal dibuat. Coba lagi.')
          return
        }
      }
      setLessonForm(null)
      setRefreshKey((key) => key + 1)
    } catch {
      setError('Tidak dapat terhubung ke server. Coba lagi.')
    } finally {
      setSaving(false)
    }
  }

  const moveSection = async (section: Section, direction: -1 | 1) => {
    const index = sections.findIndex((item) => item.id === section.id)
    const neighbor = sections[index + direction]
    if (!neighbor) return
    setSaving(true)
    await supabase
      .from('course_sections')
      .update({ order_index: neighbor.order_index })
      .eq('id', section.id)
    await supabase
      .from('course_sections')
      .update({ order_index: section.order_index })
      .eq('id', neighbor.id)
    setRefreshKey((key) => key + 1)
    setSaving(false)
  }

  const moveLesson = async (lesson: Lesson, direction: -1 | 1) => {
    const siblings = lessonsOf(lesson.section_id)
    const index = siblings.findIndex((item) => item.id === lesson.id)
    const neighbor = siblings[index + direction]
    if (!neighbor) return
    setSaving(true)
    await supabase
      .from('lessons')
      .update({ order_index: neighbor.order_index })
      .eq('id', lesson.id)
    await supabase
      .from('lessons')
      .update({ order_index: lesson.order_index })
      .eq('id', neighbor.id)
    setRefreshKey((key) => key + 1)
    setSaving(false)
  }

  const archiveSection = async (section: Section) => {
    if (!window.confirm(`Arsipkan modul "${section.title}" beserta pelajarannya?`)) return
    setSaving(true)
    await supabase
      .from('course_sections')
      .update({ archived_at: new Date().toISOString() })
      .eq('id', section.id)
    await supabase
      .from('lessons')
      .update({ archived_at: new Date().toISOString() })
      .eq('section_id', section.id)
    setRefreshKey((key) => key + 1)
    setSaving(false)
  }

  const archiveLesson = async (lesson: Lesson) => {
    if (!window.confirm(`Arsipkan pelajaran "${lesson.title}"?`)) return
    setSaving(true)
    await supabase
      .from('lessons')
      .update({ archived_at: new Date().toISOString() })
      .eq('id', lesson.id)
    setRefreshKey((key) => key + 1)
    setSaving(false)
  }

  const deleteLesson = async (lesson: Lesson) => {
    if (!window.confirm(`Hapus pelajaran "${lesson.title}"?`)) return
    setSaving(true)
    const { error: deleteError } = await supabase
      .from('lessons')
      .delete()
      .eq('id', lesson.id)
    if (deleteError) {
      setError('Pelajaran gagal dihapus karena sudah memiliki progres. Gunakan arsip.')
    }
    setRefreshKey((key) => key + 1)
    setSaving(false)
  }

  if (loading) {
    return <Spinner label="Memuat kurikulum…" />
  }

  if (loadError) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold text-text">Kurikulum</h1>
        <p role="alert" className="text-sm text-danger">
          {loadError}
        </p>
        <Button variant="secondary" onClick={() => window.location.reload()}>
          Muat ulang
        </Button>
      </div>
    )
  }

  if (notFound) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold text-text">Kurikulum</h1>
        <EmptyState
          title="Kursus tidak ditemukan"
          description="Kursus ini tidak ada atau bukan milikmu."
          action={
            <Link
              to="/guru/kursus"
              className="text-sm font-medium text-primary-strong hover:underline"
            >
              Kembali ke daftar kursus
            </Link>
          }
        />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-text">Kurikulum</h1>
        <p className="mt-1 text-sm text-text-muted">{courseTitle}</p>
        <div className="mt-2 flex flex-wrap gap-4 text-sm">
          <Link
            to={`/guru/kursus/${courseId}/edit`}
            className="font-medium text-primary-strong hover:underline"
          >
            Edit detail kursus
          </Link>
          <Link
            to="/guru/kursus"
            className="font-medium text-text-muted hover:text-text"
          >
            Kembali ke daftar kursus
          </Link>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      {sectionForm ? (
        <form
          onSubmit={submitSection}
          className="space-y-3 rounded-lg border border-border bg-surface p-4"
          noValidate
        >
          <h2 className="font-medium text-text">
            {sectionForm.mode === 'edit' ? 'Edit modul' : 'Modul baru'}
          </h2>
          <Input
            label="Judul modul"
            type="text"
            required
            maxLength={120}
            disabled={saving}
            value={sectionForm.title}
            onChange={(event) =>
              setSectionForm((prev) => (prev ? { ...prev, title: event.target.value } : prev))
            }
          />
          <label htmlFor="modul-deskripsi" className="block">
            <span className="mb-1 block text-sm font-medium text-text">
              Deskripsi (opsional)
            </span>
            <textarea
              id="modul-deskripsi"
              rows={3}
              maxLength={1000}
              disabled={saving}
              value={sectionForm.description}
              onChange={(event) =>
                setSectionForm((prev) =>
                  prev ? { ...prev, description: event.target.value } : prev,
                )
              }
              className="w-full rounded-md border border-border bg-surface px-3 py-2 text-base text-text outline-none transition-colors focus:border-primary-strong"
            />
          </label>
          <div className="flex gap-3">
            <Button type="submit" loading={saving}>
              Simpan modul
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setSectionForm(null)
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
            setSectionForm({ mode: 'add', title: '', description: '' })
            setError('')
          }}
        >
          <Plus size={18} aria-hidden="true" /> Tambah modul
        </Button>
      )}

      {sections.length === 0 ? (
        <EmptyState
          title="Belum ada modul"
          description="Mulai dengan menambahkan modul pertama."
        />
      ) : (
        <ol className="space-y-4">
          {sections.map((section, sectionIndex) => {
            const sectionLessons = lessonsOf(section.id)
            return (
              <li key={section.id} className="rounded-lg border border-border bg-surface p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-medium text-text">
                      {sectionIndex + 1}. {section.title}
                    </h2>
                    {section.description && (
                      <p className="mt-1 text-sm text-text-muted">{section.description}</p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <Link
                      to={`/guru/kursus/${courseId}/kuis`}
                      className="font-medium text-primary-strong hover:underline"
                    >
                      Kuis
                    </Link>
                    <button
                      type="button"
                      disabled={sectionIndex === 0 || saving}
                      onClick={() => void moveSection(section, -1)}
                      aria-label={`Naikkan modul ${section.title}`}
                      className="rounded-md border border-border p-1.5 text-text-muted hover:text-text disabled:opacity-40"
                    >
                      <ArrowUp size={16} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={sectionIndex === sections.length - 1 || saving}
                      onClick={() => void moveSection(section, 1)}
                      aria-label={`Turunkan modul ${section.title}`}
                      className="rounded-md border border-border p-1.5 text-text-muted hover:text-text disabled:opacity-40"
                    >
                      <ArrowDown size={16} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSectionForm({
                          mode: 'edit',
                          id: section.id,
                          title: section.title,
                          description: section.description ?? '',
                        })
                      }
                      className="font-medium text-primary-strong hover:underline"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void archiveSection(section)}
                      className="font-medium text-text-muted hover:text-danger"
                    >
                      Arsipkan
                    </button>
                  </div>
                </div>

                {sectionLessons.length === 0 ? (
                  <p className="mt-3 text-sm text-text-muted">Belum ada pelajaran.</p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {sectionLessons.map((lesson, lessonIndex) => {
                      const hasProgress = progressLessonIds.has(lesson.id)
                      return (
                        <li
                          key={lesson.id}
                          className="rounded-md border border-border bg-surface-muted/20 p-3"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="font-medium text-text">
                                {lessonIndex + 1}. {lesson.title}
                                {lesson.is_preview && (
                                  <span className="ml-2 rounded bg-primary-strong/10 px-1.5 py-0.5 text-xs font-medium text-primary-strong">
                                    Preview
                                  </span>
                                )}
                              </p>
                              <p className="mt-1 text-sm text-text-muted">
                                {lesson.video_provider ?? 'video'} ·{' '}
                                {formatDuration(lesson.duration_seconds)}
                                {hasProgress && ' · sudah ada progres'}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-sm">
                              <button
                                type="button"
                                disabled={lessonIndex === 0 || saving}
                                onClick={() => void moveLesson(lesson, -1)}
                                aria-label={`Naikkan pelajaran ${lesson.title}`}
                                className="rounded-md border border-border p-1.5 text-text-muted hover:text-text disabled:opacity-40"
                              >
                                <ArrowUp size={16} aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                disabled={lessonIndex === sectionLessons.length - 1 || saving}
                                onClick={() => void moveLesson(lesson, 1)}
                                aria-label={`Turunkan pelajaran ${lesson.title}`}
                                className="rounded-md border border-border p-1.5 text-text-muted hover:text-text disabled:opacity-40"
                              >
                                <ArrowDown size={16} aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setLessonForm({
                                    mode: 'edit',
                                    id: lesson.id,
                                    sectionId: section.id,
                                    title: lesson.title,
                                    description: lesson.description ?? '',
                                    provider: lesson.video_provider ?? 'youtube',
                                    assetId: lesson.video_asset_id ?? '',
                                    minutes: String(Math.floor(lesson.duration_seconds / 60)),
                                    seconds: String(lesson.duration_seconds % 60),
                                    isPreview: lesson.is_preview,
                                  })
                                }
                                className="font-medium text-primary-strong hover:underline"
                              >
                                Edit
                              </button>
                              {hasProgress ? (
                                <button
                                  type="button"
                                  onClick={() => void archiveLesson(lesson)}
                                  className="font-medium text-text-muted hover:text-danger"
                                >
                                  Arsipkan
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => void deleteLesson(lesson)}
                                  className="font-medium text-text-muted hover:text-danger"
                                >
                                  Hapus
                                </button>
                              )}
                            </div>
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                )}

                {lessonForm && lessonForm.sectionId === section.id ? (
                  <form
                    onSubmit={submitLesson}
                    className="mt-4 space-y-3 rounded-md border border-border p-4"
                    noValidate
                  >
                    <h3 className="font-medium text-text">
                      {lessonForm.mode === 'edit' ? 'Edit pelajaran' : 'Pelajaran baru'}
                    </h3>
                    <Input
                      label="Judul pelajaran"
                      type="text"
                      required
                      maxLength={120}
                      disabled={saving}
                      value={lessonForm.title}
                      onChange={(event) =>
                        setLessonForm((prev) =>
                          prev ? { ...prev, title: event.target.value } : prev,
                        )
                      }
                    />
                    <label htmlFor="pelajaran-deskripsi" className="block">
                      <span className="mb-1 block text-sm font-medium text-text">
                        Deskripsi (opsional)
                      </span>
                      <textarea
                        id="pelajaran-deskripsi"
                        rows={2}
                        maxLength={1000}
                        disabled={saving}
                        value={lessonForm.description}
                        onChange={(event) =>
                          setLessonForm((prev) =>
                            prev ? { ...prev, description: event.target.value } : prev,
                          )
                        }
                        className="w-full rounded-md border border-border bg-surface px-3 py-2 text-base text-text outline-none transition-colors focus:border-primary-strong"
                      />
                    </label>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label htmlFor="pelajaran-provider" className="block">
                        <span className="mb-1 block text-sm font-medium text-text">
                          Penyedia video
                        </span>
                        <select
                          id="pelajaran-provider"
                          disabled={saving}
                          value={lessonForm.provider}
                          onChange={(event) =>
                            setLessonForm((prev) =>
                              prev ? { ...prev, provider: event.target.value } : prev,
                            )
                          }
                          className="h-11 w-full rounded-md border border-border bg-surface px-3 text-base text-text outline-none transition-colors focus:border-primary-strong"
                        >
                          {PROVIDERS.map((provider) => (
                            <option key={provider} value={provider}>
                              {provider}
                            </option>
                          ))}
                        </select>
                      </label>
                      <Input
                        label="ID aset video"
                        type="text"
                        required
                        disabled={saving}
                        value={lessonForm.assetId}
                        onChange={(event) =>
                          setLessonForm((prev) =>
                            prev ? { ...prev, assetId: event.target.value } : prev,
                          )
                        }
                      />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Input
                        label="Durasi (menit)"
                        type="text"
                        inputMode="numeric"
                        required
                        disabled={saving}
                        value={lessonForm.minutes}
                        onChange={(event) =>
                          setLessonForm((prev) =>
                            prev
                              ? { ...prev, minutes: event.target.value.replace(/\D/g, '') }
                              : prev,
                          )
                        }
                      />
                      <Input
                        label="Durasi (detik)"
                        type="text"
                        inputMode="numeric"
                        disabled={saving}
                        value={lessonForm.seconds}
                        onChange={(event) =>
                          setLessonForm((prev) =>
                            prev
                              ? { ...prev, seconds: event.target.value.replace(/\D/g, '') }
                              : prev,
                          )
                        }
                      />
                    </div>
                    <label className="flex items-center gap-2 text-sm text-text">
                      <input
                        type="checkbox"
                        checked={lessonForm.isPreview}
                        disabled={saving}
                        onChange={(event) =>
                          setLessonForm((prev) =>
                            prev ? { ...prev, isPreview: event.target.checked } : prev,
                          )
                        }
                        className="h-4 w-4 rounded border-border"
                      />
                      Bisa ditonton sebagai preview
                    </label>
                    <div className="flex gap-3">
                      <Button type="submit" loading={saving}>
                        Simpan pelajaran
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => {
                          setLessonForm(null)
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
                      setLessonForm({
                        mode: 'add',
                        sectionId: section.id,
                        title: '',
                        description: '',
                        provider: 'youtube',
                        assetId: '',
                        minutes: '',
                        seconds: '',
                        isPreview: false,
                      })
                      setError('')
                    }}
                    className="mt-3"
                  >
                    <Plus size={16} aria-hidden="true" /> Tambah pelajaran
                  </Button>
                )}
              </li>
            )
          })}
        </ol>
      )}
    </div>
  )
}
