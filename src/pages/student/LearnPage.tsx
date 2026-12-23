import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import {
  ArrowLeft,
  CheckCircle,
  Clock,
  Lock,
  PlayCircle,
} from '@phosphor-icons/react'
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

type Section = {
  id: string
  title: string
  order_index: number
  lessons: Lesson[]
}

type LessonProgress = {
  watched_seconds: number
  last_position_seconds: number
  is_completed: boolean
}

type ProgressRow = LessonProgress & { lesson_id: string }

type SaveResult = {
  lesson_completed?: boolean
  progress_percent?: number
}

type LearningData = {
  course: CourseRef
  sections: Section[]
  lessons: Lesson[]
  progress: Record<string, LessonProgress>
  coursePercent: number
}

type YTPlayer = {
  getCurrentTime: () => number
  getPlayerState: () => number
  destroy: () => void
}

type YTPlayerEvent = { target: YTPlayer; data?: number }

type YTNamespace = {
  Player: new (
    element: HTMLElement,
    options: {
      videoId: string
      width: string
      height: string
      playerVars: Record<string, string | number>
      events: {
        onReady: (event: YTPlayerEvent) => void
        onStateChange: (event: YTPlayerEvent) => void
        onError: () => void
      }
    },
  ) => YTPlayer
}

declare global {
  interface Window {
    YT?: YTNamespace
    onYouTubeIframeAPIReady?: () => void
  }
}

let youtubeApiPromise: Promise<YTNamespace> | null = null

function loadYouTubeApi(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT)

  if (!youtubeApiPromise) {
    youtubeApiPromise = new Promise<YTNamespace>((resolve, reject) => {
      const previous = window.onYouTubeIframeAPIReady
      window.onYouTubeIframeAPIReady = () => {
        previous?.()
        if (window.YT?.Player) resolve(window.YT)
        else reject(new Error('Pemutar YouTube tidak tersedia'))
      }

      if (
        document.querySelector(
          'script[src="https://www.youtube.com/iframe_api"]',
        )
      ) {
        return
      }

      const script = document.createElement('script')
      script.src = 'https://www.youtube.com/iframe_api'
      script.async = true
      script.onerror = () => {
        youtubeApiPromise = null
        reject(new Error('Pemutar YouTube gagal dimuat'))
      }
      document.head.appendChild(script)
    })
  }

  return youtubeApiPromise
}

function parseYouTubeId(raw: string | null): string | null {
  const value = raw?.trim()
  if (!value) return null

  const idPattern = /^[A-Za-z0-9_-]{6,}$/
  if (idPattern.test(value)) return value

  try {
    const url = new URL(value)
    const host = url.hostname.replace(/^www\./, '')
    let id = ''
    if (host === 'youtu.be') {
      id = url.pathname.split('/')[1] ?? ''
    } else if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      if (url.pathname === '/watch') {
        id = url.searchParams.get('v') ?? ''
      } else if (
        url.pathname.startsWith('/embed/') ||
        url.pathname.startsWith('/shorts/')
      ) {
        id = url.pathname.split('/')[2] ?? ''
      }
    }
    return idPattern.test(id) ? id : null
  } catch {
    return null
  }
}

function formatDuration(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

function readCurrentTime(player: YTPlayer | null): number {
  if (!player) return 0
  try {
    return Math.max(0, player.getCurrentTime())
  } catch {
    return 0
  }
}

function PlayerPlaceholder({ message }: { message: string }) {
  return (
    <div className="flex aspect-video w-full flex-col items-center justify-center gap-3 rounded-lg border border-border bg-text p-6 text-center text-white">
      <PlayCircle size={44} aria-hidden="true" className="text-white/70" />
      <p className="max-w-md text-sm text-white/85">{message}</p>
    </div>
  )
}

function YouTubePlayer({
  lesson,
  initialProgress,
  watermark,
  onSaved,
}: {
  lesson: Lesson
  initialProgress: LessonProgress | undefined
  watermark: string
  onSaved: (lessonId: string, seconds: number, result: SaveResult) => void
}) {
  const videoId = parseYouTubeId(lesson.video_asset_id) ?? ''
  const canTrack = lesson.duration_seconds > 0
  const initialStart = useRef(
    initialProgress?.is_completed
      ? 0
      : Math.max(
          0,
          Math.floor(
            initialProgress?.last_position_seconds ||
              initialProgress?.watched_seconds ||
              0,
          ),
        ),
  )
  const containerRef = useRef<HTMLDivElement>(null)
  const playerRef = useRef<YTPlayer | null>(null)
  const aliveRef = useRef(true)
  const queueRef = useRef<Promise<void>>(Promise.resolve())
  const lastQueuedRef = useRef(-1)
  const onSavedRef = useRef(onSaved)

  const [loading, setLoading] = useState(true)
  const [playerError, setPlayerError] = useState('')
  const [saveStatus, setSaveStatus] = useState<
    'idle' | 'saving' | 'saved' | 'error'
  >('idle')
  const [retryKey, setRetryKey] = useState(0)

  useEffect(() => {
    aliveRef.current = true
    return () => {
      aliveRef.current = false
    }
  }, [])

  useEffect(() => {
    onSavedRef.current = onSaved
  }, [onSaved])

  const enqueueSave = useCallback(
    (rawSeconds: number, silent = false) => {
      if (lesson.duration_seconds <= 0) return
      const seconds = Math.min(
        lesson.duration_seconds,
        Math.max(0, Math.floor(rawSeconds)),
      )
      if (seconds <= 0 || lastQueuedRef.current === seconds) return
      lastQueuedRef.current = seconds

      if (!silent && aliveRef.current) setSaveStatus('saving')
      queueRef.current = queueRef.current.then(async () => {
        const { data, error } = await supabase.rpc('save_lesson_progress', {
          p_lesson_id: lesson.id,
          p_watched_seconds: seconds,
        })

        if (error) {
          if (aliveRef.current) {
            lastQueuedRef.current = -1
            setSaveStatus('error')
          }
          return
        }

        const result = (
          Array.isArray(data) ? data[0] : data
        ) as SaveResult | null
        onSavedRef.current(lesson.id, seconds, result ?? {})
        if (aliveRef.current) setSaveStatus('saved')
      })
    },
    [lesson.id, lesson.duration_seconds],
  )

  useEffect(() => {
    let cancelled = false
    let intervalId: number | undefined

    loadYouTubeApi()
      .then((YT) => {
        if (cancelled || !containerRef.current) return
        playerRef.current = new YT.Player(containerRef.current, {
          videoId,
          width: '100%',
          height: '100%',
          playerVars: {
            start: initialStart.current,
            rel: 0,
            modestbranding: 1,
            playsinline: 1,
            enablejsapi: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: (event) => {
              if (cancelled) return
              playerRef.current = event.target
              setLoading(false)
              intervalId = window.setInterval(() => {
                const player = playerRef.current
                if (player && player.getPlayerState() === 1) {
                  enqueueSave(readCurrentTime(player))
                }
              }, 10000)
            },
            onStateChange: (event) => {
              if (cancelled) return
              if (event.data === 2 || event.data === 0) {
                enqueueSave(readCurrentTime(event.target))
              }
            },
            onError: () => {
              if (cancelled) return
              setLoading(false)
              setPlayerError(
                'Video tidak dapat diputar. Periksa ID video YouTube atau koneksi internet.',
              )
            },
          },
        })
      })
      .catch(() => {
        if (cancelled) return
        setLoading(false)
        setPlayerError(
          'Pemutar YouTube gagal dimuat. Periksa koneksi internet lalu coba lagi.',
        )
      })

    return () => {
      cancelled = true
      if (intervalId) window.clearInterval(intervalId)
      const player = playerRef.current
      playerRef.current = null
      if (player) {
        const current = readCurrentTime(player)
        try {
          player.destroy()
        } catch {
          // Player may not have finished initialising.
        }
        enqueueSave(current, true)
      }
    }
  }, [videoId, retryKey, enqueueSave])

  const showWatermark = Boolean(watermark) && !playerError

  return (
    <div className="space-y-2">
      <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-border bg-text">
        <div
          key={retryKey}
          ref={containerRef}
          className="size-full [&>iframe]:size-full"
        />
        {loading && !playerError && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center gap-2 bg-text text-sm text-white">
            <span
              aria-hidden="true"
              className="size-5 animate-spin rounded-full border-2 border-white/40 border-t-white"
            />
            Menyiapkan pemutar…
          </div>
        )}
        {playerError && (
          <div
            role="alert"
            className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-text/95 p-4 text-center text-sm text-white"
          >
            <p>{playerError}</p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setLoading(true)
                setPlayerError('')
                setRetryKey((value) => value + 1)
              }}
            >
              Coba lagi
            </Button>
          </div>
        )}
        {showWatermark && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-3 top-11 z-10 max-w-[calc(100%-1.5rem)] truncate rounded bg-black/50 px-2 py-1 text-xs text-white/80 sm:top-3"
          >
            {watermark}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-text-muted">
        <span>
          {canTrack
            ? 'Progres tersimpan otomatis saat video diputar.'
            : 'Durasi pelajaran belum tersedia.'}
        </span>
        <span aria-live="polite">
          {saveStatus === 'saving' && 'Menyimpan progres…'}
          {saveStatus === 'saved' && 'Progres tersimpan'}
          {saveStatus === 'error' && (
            <span className="inline-flex flex-wrap items-center gap-2 text-danger">
              <span role="alert">Progres gagal disimpan.</span>
              <button
                type="button"
                onClick={() => enqueueSave(readCurrentTime(playerRef.current))}
                className="font-medium text-primary-strong underline"
              >
                Coba simpan
              </button>
            </span>
          )}
        </span>
      </div>
    </div>
  )
}

function LessonPlayer({
  lesson,
  initialProgress,
  watermark,
  onSaved,
}: {
  lesson: Lesson
  initialProgress: LessonProgress | undefined
  watermark: string
  onSaved: (lessonId: string, seconds: number, result: SaveResult) => void
}) {
  const provider = (lesson.video_provider ?? '').toLowerCase()
  if (provider !== 'youtube') {
    return (
      <PlayerPlaceholder
        message={
          lesson.video_provider
            ? `Penyedia video "${lesson.video_provider}" belum didukung di pemutar ini. Gunakan YouTube unlisted/embed.`
            : 'Penyedia video pelajaran ini belum diatur.'
        }
      />
    )
  }

  if (!parseYouTubeId(lesson.video_asset_id)) {
    return (
      <PlayerPlaceholder message="ID video YouTube belum diatur dengan benar. Hubungi Guru pengampu kursus." />
    )
  }

  return (
    <YouTubePlayer
      lesson={lesson}
      initialProgress={initialProgress}
      watermark={watermark}
      onSaved={onSaved}
    />
  )
}

export default function LearnPage() {
  const { profile, session, displayName } = useAuth()
  const userId = profile?.id
  const { slug } = useParams()
  const [, setSearchParams] = useSearchParams()

  const [data, setData] = useState<LearningData | null>(null)
  const [locked, setLocked] = useState<CourseRef | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    if (!userId || !slug) return
    let active = true

    const load = async () => {
      setLoading(true)
      setError('')
      setNotFound(false)
      setLocked(null)

      const { data: course, error: courseError } = await supabase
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
      if (!course) {
        setNotFound(true)
        setLoading(false)
        return
      }

      const courseRef = course as CourseRef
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
        setLocked(courseRef)
        setLoading(false)
        return
      }

      const { data: sectionRows, error: sectionError } = await supabase
        .from('course_sections')
        .select('id, title, order_index')
        .eq('course_id', courseRef.id)
        .is('archived_at', null)
        .order('order_index')

      if (!active) return
      if (sectionError) {
        setError('Modul kursus gagal dimuat. Coba lagi.')
        setLoading(false)
        return
      }

      const rawSections = (sectionRows ?? []) as {
        id: string
        title: string
        order_index: number
      }[]
      let lessonRows: Lesson[] = []

      if (rawSections.length > 0) {
        const { data: lessonData, error: lessonError } = await supabase
          .from('lessons')
          .select(
            'id, section_id, title, description, video_provider, video_asset_id, duration_seconds, order_index, is_preview',
          )
          .in(
            'section_id',
            rawSections.map((section) => section.id),
          )
          .is('archived_at', null)
          .order('order_index')

        if (!active) return
        if (lessonError) {
          setError('Pelajaran gagal dimuat. Coba lagi.')
          setLoading(false)
          return
        }
        lessonRows = (lessonData ?? []) as Lesson[]
      }

      const progress: Record<string, LessonProgress> = {}
      if (lessonRows.length > 0) {
        const { data: progressRows, error: progressError } = await supabase
          .from('lesson_progress')
          .select(
            'lesson_id, watched_seconds, last_position_seconds, is_completed',
          )
          .eq('user_id', userId)
          .in(
            'lesson_id',
            lessonRows.map((lesson) => lesson.id),
          )

        if (!active) return
        if (progressError) {
          setError('Progres belajar gagal dimuat. Coba lagi.')
          setLoading(false)
          return
        }
        for (const row of (progressRows ?? []) as ProgressRow[]) {
          progress[row.lesson_id] = {
            watched_seconds: row.watched_seconds,
            last_position_seconds: row.last_position_seconds,
            is_completed: row.is_completed,
          }
        }
      }

      const { data: courseProgress, error: courseProgressError } =
        await supabase
          .from('course_progress')
          .select('progress_percent')
          .eq('user_id', userId)
          .eq('course_id', courseRef.id)
          .maybeSingle()

      if (!active) return
      if (courseProgressError) {
        setError('Progres kursus gagal dimuat. Coba lagi.')
        setLoading(false)
        return
      }

      const lessonsBySection = new Map<string, Lesson[]>()
      for (const lesson of lessonRows) {
        const list = lessonsBySection.get(lesson.section_id) ?? []
        list.push(lesson)
        lessonsBySection.set(lesson.section_id, list)
      }

      const sections: Section[] = rawSections.map((section) => ({
        ...section,
        lessons: (lessonsBySection.get(section.id) ?? []).sort(
          (a, b) => a.order_index - b.order_index,
        ),
      }))
      const lessons = sections.flatMap((section) => section.lessons)
      const requestedLessonId = new URLSearchParams(
        window.location.search,
      ).get('lesson')
      const defaultLesson =
        lessons.find((lesson) => !progress[lesson.id]?.is_completed) ??
        lessons[0] ??
        null
      const selected =
        lessons.find((lesson) => lesson.id === requestedLessonId) ??
        defaultLesson

      setData({
        course: courseRef,
        sections,
        lessons,
        progress,
        coursePercent: Math.min(
          100,
          Math.max(0, courseProgress?.progress_percent ?? 0),
        ),
      })
      setSelectedId(selected?.id ?? null)
      setLoading(false)
    }

    void load()
    return () => {
      active = false
    }
  }, [userId, slug, reloadKey])

  const handleSaved = (
    lessonId: string,
    seconds: number,
    result: SaveResult,
  ) => {
    setData((prev) => {
      if (!prev) return prev
      const previous = prev.progress[lessonId]
      return {
        ...prev,
        coursePercent:
          typeof result.progress_percent === 'number'
            ? Math.min(100, Math.max(0, result.progress_percent))
            : prev.coursePercent,
        progress: {
          ...prev.progress,
          [lessonId]: {
            watched_seconds: seconds,
            last_position_seconds: seconds,
            is_completed: Boolean(previous?.is_completed || result.lesson_completed),
          },
        },
      }
    })
  }

  const selectLesson = (lessonId: string) => {
    setSelectedId(lessonId)
    setSearchParams({ lesson: lessonId }, { replace: true })
  }

  if (!profile) return null

  if (loading) {
    return <Spinner label="Memuat ruang belajar…" />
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

  if (locked) {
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
            {locked.access_type === 'subscription' && (
              <Badge tone="info">Langganan</Badge>
            )}
          </div>
          <h1 className="mt-3 break-words text-2xl font-semibold text-text">
            {locked.title}
          </h1>
          <p className="mt-2 max-w-[65ch] text-base text-text-muted">
            {locked.access_type === 'subscription'
              ? 'Langganan kamu tidak aktif. Pemutaran materi ditutup, tetapi progres dan riwayat belajar tetap tersimpan. Perpanjang langganan untuk membuka kembali materi.'
              : 'Kamu belum memiliki akses ke kursus ini. Akses dapat diperoleh melalui pembelian lifetime atau langganan yang sesuai.'}
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link
              to={
                locked.access_type === 'subscription'
                  ? '/langganan'
                  : '/katalog'
              }
              className="inline-flex min-h-11 items-center justify-center rounded-md bg-primary-strong px-4 text-sm font-medium text-white transition-colors hover:bg-primary"
            >
              {locked.access_type === 'subscription'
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

  if (error || !data) {
    return (
      <div className="space-y-4">
        <Link
          to="/siswa/kursus"
          className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary-strong hover:underline"
        >
          <ArrowLeft size={16} aria-hidden="true" /> Kursus Saya
        </Link>
        <h1 className="text-2xl font-semibold text-text">Ruang Belajar</h1>
        <p role="alert" className="text-sm text-danger">
          {error || 'Ruang belajar tidak tersedia.'}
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

  const { course, sections, lessons, progress, coursePercent } = data
  const selectedLesson =
    lessons.find((lesson) => lesson.id === selectedId) ?? null
  const completedCount = lessons.filter(
    (lesson) => progress[lesson.id]?.is_completed,
  ).length
  const watermark = [displayName, session?.user.email]
    .filter(Boolean)
    .join(' · ')
  const selectedProgress = selectedLesson
    ? progress[selectedLesson.id]
    : undefined

  return (
    <div className="space-y-5">
      <div>
        <Link
          to="/siswa/kursus"
          className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary-strong hover:underline"
        >
          <ArrowLeft size={16} aria-hidden="true" /> Kursus Saya
        </Link>
        <div className="mt-2 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm text-text-muted">Ruang Belajar</p>
            <h1 className="mt-1 break-words text-2xl font-semibold text-text">
              {course.title}
            </h1>
          </div>
          <div className="w-full shrink-0 rounded-lg border border-border bg-surface p-3 sm:w-64">
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="text-text-muted">Progres kursus</span>
              <span className="font-medium text-text">{coursePercent}%</span>
            </div>
            <div
              role="progressbar"
              aria-label={`Progres kursus ${course.title}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={coursePercent}
              className="mt-2 h-2 overflow-hidden rounded-full bg-surface-muted/40"
            >
              <div
                className="h-full rounded-full bg-primary-strong"
                style={{ width: `${coursePercent}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-text-muted">
              {completedCount} dari {lessons.length} pelajaran selesai
            </p>
          </div>
        </div>
      </div>

      {lessons.length === 0 ? (
        <EmptyState
          title="Belum ada materi"
          description="Guru belum menambahkan modul atau pelajaran pada kursus ini."
          action={
            <Link
              to="/siswa/kursus"
              className="inline-flex min-h-11 items-center justify-center rounded-md border border-border bg-surface px-4 text-sm font-medium text-primary-strong transition-colors hover:bg-surface-muted/30"
            >
              Kembali ke Kursus Saya
            </Link>
          }
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_360px]">
          <section aria-label="Pemutar pelajaran" className="min-w-0">
            {selectedLesson ? (
              <>
                <LessonPlayer
                  key={selectedLesson.id}
                  lesson={selectedLesson}
                  initialProgress={selectedProgress}
                  watermark={watermark}
                  onSaved={handleSaved}
                />
                {selectedLesson.duration_seconds <= 0 && (
                  <p
                    role="status"
                    className="mt-3 rounded-md border border-warning/40 bg-warning/10 p-3 text-sm text-warning"
                  >
                    Durasi pelajaran ini belum tersedia. Progres tidak dapat
                    disimpan dan pelajaran tidak dapat diselesaikan.
                  </p>
                )}
                <div className="mt-4 rounded-lg border border-border bg-surface p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h2 className="min-w-0 break-words text-xl font-semibold text-text">
                      {selectedLesson.title}
                    </h2>
                    <div className="flex shrink-0 flex-wrap gap-2">
                      {selectedLesson.is_preview && (
                        <Badge tone="info">Preview</Badge>
                      )}
                      {selectedProgress?.is_completed && (
                        <Badge tone="success">
                          <CheckCircle
                            size={14}
                            className="mr-1"
                            aria-hidden="true"
                          />
                          Selesai
                        </Badge>
                      )}
                    </div>
                  </div>
                  <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-text-muted">
                    <Clock size={16} aria-hidden="true" />
                    {selectedLesson.duration_seconds > 0
                      ? formatDuration(selectedLesson.duration_seconds)
                      : 'Durasi belum tersedia'}
                    {!selectedProgress?.is_completed &&
                      (selectedProgress?.last_position_seconds ?? 0) > 0 &&
                      selectedLesson.duration_seconds > 0 && (
                        <span>
                          · Lanjut dari{' '}
                          {formatDuration(
                            Math.min(
                              selectedProgress?.last_position_seconds ?? 0,
                              selectedLesson.duration_seconds,
                            ),
                          )}
                        </span>
                      )}
                  </p>
                  {selectedLesson.description && (
                    <p className="mt-3 max-w-[65ch] whitespace-pre-line text-base leading-relaxed text-text">
                      {selectedLesson.description}
                    </p>
                  )}
                </div>
              </>
            ) : (
              <EmptyState
                title="Pilih pelajaran"
                description="Pilih pelajaran dari daftar materi untuk mulai belajar."
              />
            )}
          </section>

          <aside aria-label="Daftar modul dan pelajaran" className="min-w-0">
            <div className="mb-3 rounded-lg border border-border bg-surface p-4">
              <h2 className="text-lg font-semibold text-text">
                Daftar materi
              </h2>
              <p className="mt-1 text-sm text-text-muted">
                {sections.length} modul · {lessons.length} pelajaran
              </p>
            </div>
            <div className="space-y-3">
              {sections.map((section, sectionIndex) => (
                <section
                  key={section.id}
                  className="rounded-lg border border-border bg-surface p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="min-w-0 break-words text-sm font-semibold text-text">
                      {sectionIndex + 1}. {section.title}
                    </h3>
                    <Link
                      to={`/siswa/kursus/${course.slug}/kuis/${section.id}`}
                      className="inline-flex min-h-11 items-center text-sm font-medium text-primary-strong hover:underline"
                    >
                      Kuis modul
                    </Link>
                  </div>
                  {section.lessons.length === 0 ? (
                    <p className="mt-2 text-sm text-text-muted">
                      Belum ada pelajaran.
                    </p>
                  ) : (
                    <ol className="mt-3 space-y-1.5">
                      {section.lessons.map((lesson, lessonIndex) => {
                        const selected = lesson.id === selectedLesson?.id
                        const itemProgress = progress[lesson.id]
                        const done = Boolean(itemProgress?.is_completed)
                        const started =
                          !done && (itemProgress?.watched_seconds ?? 0) > 0
                        return (
                          <li key={lesson.id}>
                            <button
                              type="button"
                              aria-current={selected ? 'true' : undefined}
                              onClick={() => selectLesson(lesson.id)}
                              className={`flex min-h-11 w-full items-start gap-3 rounded-md border px-3 py-2 text-left transition-colors ${
                                selected
                                  ? 'border-primary-strong bg-primary-strong/10'
                                  : 'border-transparent hover:bg-surface-muted/20'
                              }`}
                            >
                              <span className="mt-0.5 shrink-0">
                                {done ? (
                                  <CheckCircle
                                    size={18}
                                    weight="fill"
                                    className="text-success"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <PlayCircle
                                    size={18}
                                    weight={selected ? 'fill' : 'regular'}
                                    className={
                                      selected
                                        ? 'text-primary-strong'
                                        : 'text-text-muted'
                                    }
                                    aria-hidden="true"
                                  />
                                )}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span
                                  className={`block break-words text-sm font-medium ${
                                    selected
                                      ? 'text-primary-strong'
                                      : 'text-text'
                                  }`}
                                >
                                  {lessonIndex + 1}. {lesson.title}
                                </span>
                                <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-text-muted">
                                  <span className="inline-flex items-center gap-1">
                                    <Clock size={14} aria-hidden="true" />
                                    {lesson.duration_seconds > 0
                                      ? formatDuration(lesson.duration_seconds)
                                      : 'Durasi belum ada'}
                                  </span>
                                  {lesson.is_preview && (
                                    <Badge tone="info">Preview</Badge>
                                  )}
                                  {done && <Badge tone="success">Selesai</Badge>}
                                  {started && <span>Sedang dipelajari</span>}
                                </span>
                              </span>
                            </button>
                          </li>
                        )
                      })}
                    </ol>
                  )}
                </section>
              ))}
            </div>
          </aside>
        </div>
      )}
    </div>
  )
}
