import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Image } from '@phosphor-icons/react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { type CourseStatus } from '../../lib/course-status'
import { formatRupiah } from '../../lib/format'
import { Input } from '../../components/ui/Input'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Spinner } from '../../components/ui/Spinner'

const MAX_THUMBNAIL_BYTES = 2 * 1024 * 1024
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

type Level = 'beginner' | 'intermediate' | 'advanced'
type AccessType = 'lifetime' | 'subscription'

const levelOptions: { value: Level; label: string }[] = [
  { value: 'beginner', label: 'Pemula' },
  { value: 'intermediate', label: 'Menengah' },
  { value: 'advanced', label: 'Lanjutan' },
]

type Category = { id: string; name: string }

type CourseRow = {
  id: string
  title: string
  slug: string
  description: string | null
  category_id: string | null
  level: Level
  access_type: AccessType
  price: number | null
  thumbnail_path: string | null
  status: CourseStatus
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
}

async function findAvailableSlug(base: string, excludeId?: string) {
  let candidate = base
  let suffix = 1
  for (;;) {
    let query = supabase.from('courses').select('id').eq('slug', candidate).limit(1)
    if (excludeId) query = query.neq('id', excludeId)
    const { data, error } = await query
    if (error) throw error
    if (!data || data.length === 0) return candidate
    suffix += 1
    candidate = `${base}-${suffix}`
  }
}

type FieldErrors = {
  title?: string
  description?: string
  category?: string
  price?: string
}

export default function CourseFormPage() {
  const { profile } = useAuth()
  const navigate = useNavigate()
  const { id: courseId } = useParams()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [saving, setSaving] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [error, setError] = useState('')
  const [errors, setErrors] = useState<FieldErrors>({})

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [level, setLevel] = useState<Level>('beginner')
  const [accessType, setAccessType] = useState<AccessType>('lifetime')
  const [price, setPrice] = useState('')
  const priceDisplay = price ? new Intl.NumberFormat('id-ID').format(Number(price)) : ''
  const [thumbnailPath, setThumbnailPath] = useState<string | null>(null)
  const [thumbnailPreview, setThumbnailPreview] = useState<string | null>(null)
  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null)
  const [slugPreview, setSlugPreview] = useState('')

  useEffect(() => {
    if (!profile) return
    let active = true

    const load = async () => {
      setLoading(true)
      setLoadError('')

      const { data: categoryData, error: categoryError } = await supabase
        .from('categories')
        .select('id, name')
        .eq('is_active', true)
        .order('name')

      if (!active) return
      if (categoryError) {
        setLoadError('Kategori gagal dimuat. Coba lagi.')
        setLoading(false)
        return
      }
      setCategories(categoryData ?? [])

      if (!courseId) {
        setLoading(false)
        return
      }

      const { data: course, error: courseError } = await supabase
        .from('courses')
        .select(
          'id, title, slug, description, category_id, level, access_type, price, thumbnail_path, status',
        )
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

      const row = course as CourseRow

      setTitle(row.title)
      setDescription(row.description ?? '')
      setCategoryId(row.category_id ?? '')
      setLevel(row.level)
      setAccessType(row.access_type)
      setPrice(row.price != null ? String(row.price) : '')
      setThumbnailPath(row.thumbnail_path)
      setSlugPreview(row.slug)
      if (row.thumbnail_path) {
        setThumbnailPreview(
          supabase.storage.from('course-thumbnails').getPublicUrl(row.thumbnail_path)
            .data.publicUrl,
        )
      }
      setLoading(false)
    }

    void load()
    return () => {
      active = false
    }
  }, [profile, courseId])

  useEffect(() => {
    return () => {
      if (thumbnailPreview?.startsWith('blob:')) URL.revokeObjectURL(thumbnailPreview)
    }
  }, [thumbnailPreview])

  const handleThumbnailChange = (event: ChangeEvent<HTMLInputElement>) => {
    setError('')
    const chosen = event.target.files?.[0]
    if (!chosen) return

    if (!ALLOWED_TYPES.includes(chosen.type)) {
      setError('Thumbnail harus berformat JPG, PNG, atau WebP.')
      event.target.value = ''
      return
    }
    if (chosen.size > MAX_THUMBNAIL_BYTES) {
      setError('Ukuran thumbnail maksimal 2 MB.')
      event.target.value = ''
      return
    }

    setThumbnailFile(chosen)
    setThumbnailPreview(URL.createObjectURL(chosen))
  }

  const handleTitleBlur = async () => {
    const base = slugify(title.trim())
    if (!base) {
      setSlugPreview('')
      return
    }
    try {
      setSlugPreview(await findAvailableSlug(base, courseId))
    } catch {
      setSlugPreview(base)
    }
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (saving || !profile) return
    setError('')

    const trimmedTitle = title.trim()
    const trimmedDescription = description.trim()
    const priceNumber = Number.parseInt(price, 10)
    const nextErrors: FieldErrors = {}

    if (!trimmedTitle) {
      nextErrors.title = 'Judul wajib diisi.'
    } else if (trimmedTitle.length < 3) {
      nextErrors.title = 'Judul minimal 3 karakter.'
    } else if (trimmedTitle.length > 120) {
      nextErrors.title = 'Judul maksimal 120 karakter.'
    }
    if (trimmedDescription.length > 2000) {
      nextErrors.description = 'Deskripsi maksimal 2000 karakter.'
    }
    if (!categoryId) {
      nextErrors.category = 'Pilih kategori.'
    }
    if (accessType === 'lifetime') {
      if (!Number.isInteger(priceNumber) || priceNumber <= 0) {
        nextErrors.price = 'Harga wajib lebih dari 0 untuk akses selamanya.'
      }
    }

    setErrors(nextErrors)
    if (Object.values(nextErrors).some(Boolean)) return

    setSaving(true)
    try {
      let nextThumbnailPath = thumbnailPath
      if (thumbnailFile) {
        const extension = EXTENSIONS[thumbnailFile.type] ?? 'jpg'
        const path = `${profile.id}/${Date.now()}.${extension}`
        const { error: uploadError } = await supabase.storage
          .from('course-thumbnails')
          .upload(path, thumbnailFile, {
            cacheControl: '3600',
            upsert: true,
            contentType: thumbnailFile.type,
          })
        if (uploadError) {
          setError('Thumbnail gagal diunggah. Coba lagi.')
          return
        }
        nextThumbnailPath = path
      }

      const baseSlug = slugify(trimmedTitle) || 'kursus'
      const slug = await findAvailableSlug(baseSlug, courseId)

      const payload = {
        title: trimmedTitle,
        slug,
        description: trimmedDescription || null,
        category_id: categoryId,
        level,
        access_type: accessType,
        price: accessType === 'lifetime' ? priceNumber : null,
        thumbnail_path: nextThumbnailPath,
      }

      if (courseId) {
        const { error: updateError } = await supabase
          .from('courses')
          .update(payload)
          .eq('id', courseId)
          .eq('teacher_id', profile.id)
        if (updateError) {
          setError('Kursus gagal disimpan. Coba lagi.')
          return
        }
      } else {
        const { error: insertError } = await supabase
          .from('courses')
          .insert({ ...payload, teacher_id: profile.id, status: 'draft' })
        if (insertError) {
          setError('Kursus gagal dibuat. Coba lagi.')
          return
        }
      }

      navigate('/guru/kursus')
    } catch {
      setError('Tidak dapat terhubung ke server. Periksa koneksi lalu coba lagi.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return <Spinner label="Memuat form kursus…" />
  }

  if (loadError) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold text-text">Form Kursus</h1>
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
        <h1 className="text-2xl font-semibold text-text">Form Kursus</h1>
        <EmptyState
          title="Kursus tidak ditemukan"
          description="Kursus ini tidak ada atau bukan milikmu."
          action={
            <Link to="/guru/kursus" className="text-sm font-medium text-primary-strong hover:underline">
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
        <h1 className="text-2xl font-semibold text-text">
          {courseId ? 'Edit Kursus' : 'Buat Kursus'}
        </h1>
        <p className="mt-1 text-sm text-text-muted">
          {courseId
            ? 'Perubahan langsung tersimpan ke kursusmu.'
            : 'Kursus baru disimpan sebagai draf. Ajukan review setelah kurikulum siap.'}
        </p>
        {courseId && (
          <div className="mt-2 flex flex-wrap gap-3 text-sm">
            <Link
              to={`/guru/kursus/${courseId}/kurikulum`}
              className="font-medium text-primary-strong hover:underline"
            >
              Atur materi & kurikulum
            </Link>
            <Link
              to={`/guru/kursus/${courseId}/review`}
              className="font-medium text-primary-strong hover:underline"
            >
              Status review
            </Link>
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} className="max-w-2xl space-y-4" noValidate>
        <div>
          <Input
            label="Judul kursus"
            type="text"
            required
            maxLength={120}
            disabled={saving}
            error={errors.title}
            value={title}
            onChange={(event) => {
              setTitle(event.target.value)
              setErrors((prev) => ({ ...prev, title: undefined }))
            }}
            onBlur={() => void handleTitleBlur()}
          />
          <p className="mt-1 text-xs text-text-muted">
            {slugPreview ? `Slug: ${slugPreview}` : 'Slug dibuat otomatis dari judul.'}
          </p>
        </div>

        <label htmlFor="deskripsi" className="block">
          <span className="mb-1 block text-sm font-medium text-text">Deskripsi</span>
          <textarea
            id="deskripsi"
            rows={5}
            maxLength={2000}
            disabled={saving}
            value={description}
            onChange={(event) => {
              setDescription(event.target.value)
              setErrors((prev) => ({ ...prev, description: undefined }))
            }}
            aria-invalid={errors.description ? true : undefined}
            aria-describedby={errors.description ? 'deskripsi-error' : 'deskripsi-help'}
            className={`w-full rounded-md border bg-surface px-3 py-2 text-base text-text outline-none transition-colors focus:border-primary-strong ${
              errors.description ? 'border-danger' : 'border-border'
            }`}
          />
          {errors.description ? (
            <span id="deskripsi-error" role="alert" className="mt-1 block text-sm text-danger">
              {errors.description}
            </span>
          ) : (
            <span id="deskripsi-help" className="mt-1 block text-xs text-text-muted">
              Maksimal 2000 karakter.
            </span>
          )}
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <label htmlFor="kategori" className="block">
            <span className="mb-1 block text-sm font-medium text-text">Kategori</span>
            <select
              id="kategori"
              required
              disabled={saving}
              value={categoryId}
              onChange={(event) => {
                setCategoryId(event.target.value)
                setErrors((prev) => ({ ...prev, category: undefined }))
              }}
              aria-invalid={errors.category ? true : undefined}
              aria-describedby={errors.category ? 'kategori-error' : undefined}
              className={`h-11 w-full rounded-md border bg-surface px-3 text-base text-text outline-none transition-colors focus:border-primary-strong ${
                errors.category ? 'border-danger' : 'border-border'
              }`}
            >
              <option value="">Pilih kategori</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
            {errors.category && (
              <span id="kategori-error" role="alert" className="mt-1 block text-sm text-danger">
                {errors.category}
              </span>
            )}
          </label>

          <label htmlFor="level" className="block">
            <span className="mb-1 block text-sm font-medium text-text">Level</span>
            <select
              id="level"
              disabled={saving}
              value={level}
              onChange={(event) => setLevel(event.target.value as Level)}
              className="h-11 w-full rounded-md border border-border bg-surface px-3 text-base text-text outline-none transition-colors focus:border-primary-strong"
            >
              {levelOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label htmlFor="akses" className="block">
            <span className="mb-1 block text-sm font-medium text-text">Tipe akses</span>
            <select
              id="akses"
              disabled={saving}
              value={accessType}
              onChange={(event) => {
                const next = event.target.value as AccessType
                setAccessType(next)
                if (next === 'subscription') {
                  setPrice('')
                  setErrors((prev) => ({ ...prev, price: undefined }))
                }
              }}
              className="h-11 w-full rounded-md border border-border bg-surface px-3 text-base text-text outline-none transition-colors focus:border-primary-strong"
            >
              <option value="lifetime">Akses selamanya</option>
              <option value="subscription">Langganan</option>
            </select>
          </label>

          <Input
            label="Harga (Rp)"
            type="text"
            inputMode="numeric"
            disabled={saving || accessType === 'subscription'}
            error={errors.price}
            value={priceDisplay}
            onChange={(event) => {
              setPrice(event.target.value.replace(/\D/g, ''))
              setErrors((prev) => ({ ...prev, price: undefined }))
            }}
          />
        </div>

        {accessType === 'subscription' ? (
          <p className="text-xs text-text-muted">
            Kursus langganan diakses lewat paket; harga per kursus tidak diisi.
          </p>
        ) : (
          price && (
            <p className="text-xs text-text-muted">
              Harga tampil: {formatRupiah(Number.parseInt(price, 10))}
            </p>
          )
        )}

        <div>
          <span className="mb-1 block text-sm font-medium text-text">Thumbnail</span>
          <div className="flex items-center gap-4">
            {thumbnailPreview ? (
              <img
                src={thumbnailPreview}
                alt="Pratinjau thumbnail"
                className="h-20 w-32 rounded-md border border-border object-cover"
              />
            ) : (
              <span className="grid h-20 w-32 place-items-center rounded-md border border-dashed border-border text-text-muted">
                <Image size={28} aria-hidden="true" />
              </span>
            )}
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept={ALLOWED_TYPES.join(',')}
                onChange={handleThumbnailChange}
                disabled={saving}
                className="block w-full text-sm text-text-muted file:mr-3 file:rounded-md file:border file:border-border file:bg-surface file:px-3 file:py-2 file:text-sm file:font-medium file:text-text hover:file:bg-surface-muted/30"
                aria-describedby="thumbnail-help"
              />
              <p id="thumbnail-help" className="mt-1 text-xs text-text-muted">
                JPG, PNG, atau WebP. Maksimal 2 MB.
              </p>
            </div>
          </div>
        </div>

        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}

        <div className="flex items-center gap-3">
          <Button type="submit" loading={saving}>
            {courseId ? 'Simpan perubahan' : 'Simpan draf'}
          </Button>
          <Link
            to="/guru/kursus"
            className="text-sm font-medium text-text-muted hover:text-text"
          >
            Batal
          </Link>
        </div>
      </form>
    </div>
  )
}
