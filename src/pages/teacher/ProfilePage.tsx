import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { Input } from '../../components/ui/Input'
import { Button } from '../../components/ui/Button'
import { Spinner } from '../../components/ui/Spinner'

const MAX_AVATAR_BYTES = 2 * 1024 * 1024
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

type FieldErrors = {
  displayName?: string
  bio?: string
  expertise?: string
}

export default function TeacherProfilePage() {
  const { profile, refreshProfile } = useAuth()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [displayName, setDisplayName] = useState('')
  const [bio, setBio] = useState('')
  const [expertise, setExpertise] = useState('')
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [file, setFile] = useState<File | null>(null)

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!profile) return
    let active = true

    const load = async () => {
      const { data, error: loadError } = await supabase
        .from('teacher_profiles')
        .select('display_name, bio, expertise')
        .eq('user_id', profile.id)
        .maybeSingle()

      if (!active) return
      if (loadError) {
        setError('Profil gagal dimuat. Coba lagi.')
        setLoading(false)
        return
      }

      setDisplayName(data?.display_name ?? profile.full_name ?? '')
      setBio(data?.bio ?? '')
      setExpertise(data?.expertise ?? '')
      setAvatarUrl(profile.avatar_url)
      setPreview(profile.avatar_url)
      setLoading(false)
    }

    void load()
    return () => {
      active = false
    }
  }, [profile])

  useEffect(() => {
    return () => {
      if (preview?.startsWith('blob:')) URL.revokeObjectURL(preview)
    }
  }, [preview])

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    setError('')
    setNotice('')
    const chosen = event.target.files?.[0]
    if (!chosen) return

    if (!ALLOWED_TYPES.includes(chosen.type)) {
      setError('Avatar harus berformat JPG, PNG, atau WebP.')
      event.target.value = ''
      return
    }
    if (chosen.size > MAX_AVATAR_BYTES) {
      setError('Ukuran avatar maksimal 2 MB.')
      event.target.value = ''
      return
    }

    setFile(chosen)
    setPreview(URL.createObjectURL(chosen))
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (saving || !profile) return
    setError('')
    setNotice('')

    const name = displayName.trim()
    const nextErrors: FieldErrors = {}
    if (!name) {
      nextErrors.displayName = 'Nama tampilan wajib diisi.'
    } else if (name.length < 2) {
      nextErrors.displayName = 'Nama tampilan minimal 2 karakter.'
    } else if (name.length > 80) {
      nextErrors.displayName = 'Nama tampilan maksimal 80 karakter.'
    }
    if (bio.trim().length > 500) {
      nextErrors.bio = 'Bio maksimal 500 karakter.'
    }
    if (expertise.trim().length > 120) {
      nextErrors.expertise = 'Keahlian maksimal 120 karakter.'
    }

    setErrors(nextErrors)
    if (Object.values(nextErrors).some(Boolean)) return

    setSaving(true)
    try {
      let nextAvatar = avatarUrl

      if (file) {
        const extension = EXTENSIONS[file.type] ?? 'jpg'
        const path = `${profile.id}/avatar-${Date.now()}.${extension}`
        const { error: uploadError } = await supabase.storage
          .from('avatars')
          .upload(path, file, {
            cacheControl: '3600',
            upsert: true,
            contentType: file.type,
          })

        if (uploadError) {
          setError('Avatar gagal diunggah. Coba lagi.')
          return
        }

        nextAvatar = supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl
      }

      const { error: saveError } = await supabase
        .from('teacher_profiles')
        .upsert(
          {
            user_id: profile.id,
            display_name: name,
            bio: bio.trim() || null,
            expertise: expertise.trim() || null,
          },
          { onConflict: 'user_id' },
        )

      if (saveError) {
        setError('Profil gagal disimpan. Coba lagi.')
        return
      }

      if (nextAvatar !== avatarUrl) {
        const { error: avatarError } = await supabase
          .from('profiles')
          .update({ avatar_url: nextAvatar })
          .eq('id', profile.id)

        if (avatarError) {
          setError('Avatar terunggah tetapi gagal diperbarui. Coba simpan lagi.')
          return
        }
      }

      setAvatarUrl(nextAvatar)
      setPreview(nextAvatar)
      setFile(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
      setNotice('Profil berhasil disimpan.')
      await refreshProfile()
    } catch {
      setError('Tidak dapat terhubung ke server. Periksa koneksi lalu coba lagi.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return <Spinner label="Memuat profil…" />
  }

  const initial = (displayName || 'G').trim().charAt(0).toUpperCase()

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-text">Profil Guru</h1>
        <p className="mt-1 text-sm text-text-muted">
          Informasi ini tampil pada halaman kursus publik milikmu.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <span className="mb-1 block text-sm font-medium text-text">Avatar</span>
            <div className="flex items-center gap-4">
              {preview ? (
                <img
                  src={preview}
                  alt="Pratinjau avatar"
                  className="size-16 rounded-full object-cover"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="grid size-16 place-items-center rounded-full bg-primary-strong/10 text-xl font-semibold text-primary-strong"
                >
                  {initial}
                </span>
              )}
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={ALLOWED_TYPES.join(',')}
                  onChange={handleFileChange}
                  disabled={saving}
                  className="block w-full text-sm text-text-muted file:mr-3 file:rounded-md file:border file:border-border file:bg-surface file:px-3 file:py-2 file:text-sm file:font-medium file:text-text hover:file:bg-surface-muted/30"
                  aria-describedby="avatar-help"
                />
                <p id="avatar-help" className="mt-1 text-xs text-text-muted">
                  JPG, PNG, atau WebP. Maksimal 2 MB.
                </p>
              </div>
            </div>
          </div>

          <Input
            label="Nama tampilan"
            type="text"
            required
            maxLength={80}
            disabled={saving}
            error={errors.displayName}
            value={displayName}
            onChange={(event) => {
              setDisplayName(event.target.value)
              setErrors((prev) => ({ ...prev, displayName: undefined }))
            }}
          />

          <Input
            label="Keahlian"
            type="text"
            maxLength={120}
            disabled={saving}
            error={errors.expertise}
            value={expertise}
            onChange={(event) => {
              setExpertise(event.target.value)
              setErrors((prev) => ({ ...prev, expertise: undefined }))
            }}
          />

          <label htmlFor="bio" className="block">
            <span className="mb-1 block text-sm font-medium text-text">Bio</span>
            <textarea
              id="bio"
              rows={5}
              maxLength={500}
              disabled={saving}
              value={bio}
              onChange={(event) => {
                setBio(event.target.value)
                setErrors((prev) => ({ ...prev, bio: undefined }))
              }}
              aria-invalid={errors.bio ? true : undefined}
              aria-describedby={errors.bio ? 'bio-error' : 'bio-help'}
              className={`w-full rounded-md border bg-surface px-3 py-2 text-base text-text outline-none transition-colors focus:border-primary-strong ${
                errors.bio ? 'border-danger' : 'border-border'
              }`}
            />
            {errors.bio ? (
              <span id="bio-error" role="alert" className="mt-1 block text-sm text-danger">
                {errors.bio}
              </span>
            ) : (
              <span id="bio-help" className="mt-1 block text-xs text-text-muted">
                Maksimal 500 karakter.
              </span>
            )}
          </label>

          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          {notice && (
            <p role="status" className="text-sm text-success">
              {notice}
            </p>
          )}

          <Button type="submit" loading={saving}>
            Simpan profil
          </Button>
        </form>

        <aside aria-label="Pratinjau profil publik" className="h-fit rounded-lg border border-border bg-surface p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-text-muted">
            Pratinjau publik
          </p>
          <div className="mt-4 flex items-center gap-3">
            {preview ? (
              <img
                src={preview}
                alt=""
                className="size-14 rounded-full object-cover"
              />
            ) : (
              <span
                aria-hidden="true"
                className="grid size-14 place-items-center rounded-full bg-primary-strong/10 text-lg font-semibold text-primary-strong"
              >
                {initial}
              </span>
            )}
            <div className="min-w-0">
              <p className="truncate font-semibold text-text">
                {displayName.trim() || 'Nama Guru'}
              </p>
              <p className="truncate text-sm text-text-muted">
                {expertise.trim() || 'Keahlian belum diisi'}
              </p>
            </div>
          </div>
          <p className="mt-4 text-sm text-text-muted">
            {bio.trim() || 'Bio belum diisi.'}
          </p>
        </aside>
      </div>
    </div>
  )
}
