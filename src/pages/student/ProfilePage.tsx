import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react'
import type { AuthError } from '@supabase/supabase-js'
import { CheckCircle, WarningCircle } from '@phosphor-icons/react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { validateNewPassword } from '../../lib/validation'
import { Input } from '../../components/ui/Input'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { PasswordToggle } from '../../components/ui/PasswordToggle'

const MAX_AVATAR_BYTES = 2 * 1024 * 1024
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

type ProfileErrors = { name?: string }
type PasswordErrors = { next?: string; confirm?: string }

function mapPasswordError(error: AuthError): string {
  if (error.code === 'weak_password' || error.code === 'validation_failed') {
    return 'Kata sandi terlalu lemah. Gunakan minimal 8 karakter berisi huruf dan angka.'
  }
  if (error.code === 'same_password') {
    return 'Kata sandi baru tidak boleh sama dengan kata sandi lama.'
  }
  if (error.status === 429) {
    return 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.'
  }
  return 'Kata sandi gagal diperbarui. Coba lagi.'
}

export default function StudentProfilePage() {
  const { profile, session, refreshProfile } = useAuth()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [fullName, setFullName] = useState(profile?.full_name ?? '')
  const [avatarUrl, setAvatarUrl] = useState<string | null>(
    profile?.avatar_url ?? null,
  )
  const [preview, setPreview] = useState<string | null>(
    profile?.avatar_url ?? null,
  )
  const [file, setFile] = useState<File | null>(null)
  const [profileErrors, setProfileErrors] = useState<ProfileErrors>({})
  const [profileError, setProfileError] = useState('')
  const [profileNotice, setProfileNotice] = useState('')
  const [savingProfile, setSavingProfile] = useState(false)

  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showNew, setShowNew] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [passwordErrors, setPasswordErrors] = useState<PasswordErrors>({})
  const [passwordError, setPasswordError] = useState('')
  const [passwordNotice, setPasswordNotice] = useState('')
  const [savingPassword, setSavingPassword] = useState(false)

  useEffect(() => {
    return () => {
      if (preview?.startsWith('blob:')) URL.revokeObjectURL(preview)
    }
  }, [preview])

  if (!profile) return null

  const email = session?.user.email ?? ''
  const emailVerified = Boolean(
    session?.user.email_confirmed_at || session?.user.confirmed_at,
  )
  const initial = (fullName.trim() || email || 'S').charAt(0).toUpperCase()

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    setProfileError('')
    setProfileNotice('')
    const chosen = event.target.files?.[0]
    if (!chosen) return

    if (!ALLOWED_TYPES.includes(chosen.type)) {
      setProfileError('Avatar harus berformat JPG, PNG, atau WebP.')
      event.target.value = ''
      return
    }
    if (chosen.size > MAX_AVATAR_BYTES) {
      setProfileError('Ukuran avatar maksimal 2 MB.')
      event.target.value = ''
      return
    }

    setFile(chosen)
    setPreview(URL.createObjectURL(chosen))
  }

  const handleProfileSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (savingProfile) return
    setProfileError('')
    setProfileNotice('')

    const name = fullName.trim()
    const nextErrors: ProfileErrors = {}
    if (!name) {
      nextErrors.name = 'Nama wajib diisi.'
    } else if (name.length < 2) {
      nextErrors.name = 'Nama minimal 2 karakter.'
    } else if (name.length > 80) {
      nextErrors.name = 'Nama maksimal 80 karakter.'
    }
    setProfileErrors(nextErrors)
    if (nextErrors.name) return

    setSavingProfile(true)
    let uploadedPath: string | null = null
    try {
      let nextAvatar = avatarUrl
      let avatarChanged = false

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
          setProfileError('Avatar gagal diunggah. Coba lagi.')
          return
        }

        uploadedPath = path
        avatarChanged = true
        nextAvatar = supabase.storage.from('avatars').getPublicUrl(path).data
          .publicUrl
      }

      const updates: { full_name: string; avatar_url?: string } = {
        full_name: name,
      }
      if (avatarChanged && nextAvatar) updates.avatar_url = nextAvatar

      const { error: saveError } = await supabase
        .from('profiles')
        .update(updates)
        .eq('id', profile.id)
        .select('id')
        .single()

      if (saveError) {
        if (uploadedPath) {
          await supabase.storage.from('avatars').remove([uploadedPath])
          uploadedPath = null
        }
        setProfileError(
          'Profil gagal disimpan. Pastikan akun aktif lalu coba lagi.',
        )
        return
      }

      setAvatarUrl(nextAvatar)
      setPreview(nextAvatar)
      setFile(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
      setProfileNotice('Profil berhasil disimpan.')
      await refreshProfile()
    } catch {
      if (uploadedPath) {
        await supabase.storage.from('avatars').remove([uploadedPath])
      }
      setProfileError(
        'Tidak dapat terhubung ke server. Periksa koneksi lalu coba lagi.',
      )
    } finally {
      setSavingProfile(false)
    }
  }

  const handlePasswordSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (savingPassword) return
    setPasswordError('')
    setPasswordNotice('')

    const nextErrors: PasswordErrors = {
      next: !newPassword
        ? 'Kata sandi baru wajib diisi.'
        : validateNewPassword(newPassword),
      confirm: !confirmPassword
        ? 'Konfirmasi kata sandi wajib diisi.'
        : confirmPassword !== newPassword
          ? 'Konfirmasi kata sandi tidak cocok.'
          : '',
    }
    setPasswordErrors(nextErrors)
    if (nextErrors.next || nextErrors.confirm) return

    setSavingPassword(true)
    try {
      const { error: updateError } = await supabase.auth.updateUser({
        password: newPassword,
      })

      if (updateError) {
        setPasswordError(mapPasswordError(updateError))
        return
      }

      setNewPassword('')
      setConfirmPassword('')
      setPasswordNotice('Kata sandi berhasil diperbarui.')
    } catch {
      setPasswordError(
        'Tidak dapat terhubung ke server. Periksa koneksi lalu coba lagi.',
      )
    } finally {
      setSavingPassword(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-text">Profil & Pengaturan</h1>
        <p className="mt-1 text-sm text-text-muted">
          Kelola nama, avatar, dan kata sandi akun Siswa kamu.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-6">
          <section
            aria-labelledby="profil-siswa"
            className="rounded-lg border border-border bg-surface p-5 sm:p-6"
          >
            <div>
              <h2
                id="profil-siswa"
                className="text-lg font-semibold text-text"
              >
                Profil
              </h2>
              <p className="mt-1 text-sm text-text-muted">
                Informasi ini tampil pada area akunmu.
              </p>
            </div>

            <form
              onSubmit={handleProfileSubmit}
              className="mt-5 space-y-4"
              noValidate
            >
              <div>
                <label
                  htmlFor="avatar-file"
                  className="mb-1 block text-sm font-medium text-text"
                >
                  Avatar
                </label>
                <div className="flex items-center gap-4">
                  {preview ? (
                    <img
                      src={preview}
                      alt="Pratinjau avatar"
                      className="size-16 shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="grid size-16 shrink-0 place-items-center rounded-full bg-primary-strong/10 text-xl font-semibold text-primary-strong"
                    >
                      {initial}
                    </span>
                  )}
                  <div className="min-w-0">
                    <input
                      ref={fileInputRef}
                      id="avatar-file"
                      type="file"
                      accept={ALLOWED_TYPES.join(',')}
                      onChange={handleFileChange}
                      disabled={savingProfile}
                      className="block w-full text-sm text-text-muted file:mr-3 file:min-h-11 file:rounded-md file:border file:border-border file:bg-surface file:px-3 file:text-sm file:font-medium file:text-text hover:file:bg-surface-muted/30 disabled:cursor-not-allowed disabled:opacity-60"
                      aria-describedby="avatar-help"
                    />
                    <p
                      id="avatar-help"
                      className="mt-1 text-xs text-text-muted"
                    >
                      JPG, PNG, atau WebP. Maksimal 2 MB.
                    </p>
                  </div>
                </div>
              </div>

              <Input
                label="Nama lengkap"
                type="text"
                required
                autoComplete="name"
                maxLength={80}
                disabled={savingProfile}
                error={profileErrors.name}
                value={fullName}
                onChange={(event) => {
                  setFullName(event.target.value)
                  setProfileErrors((prev) => ({ ...prev, name: undefined }))
                }}
              />

              {profileError && (
                <p role="alert" className="text-sm text-danger">
                  {profileError}
                </p>
              )}
              {profileNotice && (
                <p role="status" className="text-sm text-success">
                  {profileNotice}
                </p>
              )}

              <Button type="submit" loading={savingProfile}>
                Simpan profil
              </Button>
            </form>
          </section>

          <section
            aria-labelledby="ganti-password"
            className="rounded-lg border border-border bg-surface p-5 sm:p-6"
          >
            <div>
              <h2
                id="ganti-password"
                className="text-lg font-semibold text-text"
              >
                Ganti kata sandi
              </h2>
              <p className="mt-1 text-sm text-text-muted">
                Gunakan minimal 8 karakter yang berisi huruf dan angka.
              </p>
            </div>

            <form
              onSubmit={handlePasswordSubmit}
              className="mt-5 space-y-4"
              noValidate
            >
              <Input
                label="Kata sandi baru"
                type={showNew ? 'text' : 'password'}
                required
                autoComplete="new-password"
                disabled={savingPassword}
                error={passwordErrors.next}
                value={newPassword}
                onChange={(event) => {
                  setNewPassword(event.target.value)
                  setPasswordErrors((prev) => ({ ...prev, next: undefined }))
                }}
                action={
                  <PasswordToggle
                    shown={showNew}
                    onToggle={() => setShowNew((value) => !value)}
                    disabled={savingPassword}
                  />
                }
              />

              <Input
                label="Konfirmasi kata sandi baru"
                type={showConfirm ? 'text' : 'password'}
                required
                autoComplete="new-password"
                disabled={savingPassword}
                error={passwordErrors.confirm}
                value={confirmPassword}
                onChange={(event) => {
                  setConfirmPassword(event.target.value)
                  setPasswordErrors((prev) => ({
                    ...prev,
                    confirm: undefined,
                  }))
                }}
                action={
                  <PasswordToggle
                    shown={showConfirm}
                    onToggle={() => setShowConfirm((value) => !value)}
                    disabled={savingPassword}
                  />
                }
              />

              {passwordError && (
                <p role="alert" className="text-sm text-danger">
                  {passwordError}
                </p>
              )}
              {passwordNotice && (
                <p role="status" className="text-sm text-success">
                  {passwordNotice}
                </p>
              )}

              <Button
                type="submit"
                variant="secondary"
                loading={savingPassword}
              >
                Perbarui kata sandi
              </Button>
            </form>
          </section>
        </div>

        <aside className="space-y-4">
          <section
            aria-labelledby="pratinjau-profil"
            className="rounded-lg border border-border bg-surface p-5"
          >
            <h2
              id="pratinjau-profil"
              className="text-xs font-medium uppercase tracking-wide text-text-muted"
            >
              Pratinjau profil
            </h2>
            <div className="mt-4 flex items-center gap-3">
              {preview ? (
                <img
                  src={preview}
                  alt=""
                  className="size-14 shrink-0 rounded-full object-cover"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="grid size-14 shrink-0 place-items-center rounded-full bg-primary-strong/10 text-lg font-semibold text-primary-strong"
                >
                  {initial}
                </span>
              )}
              <div className="min-w-0">
                <p className="break-words font-semibold text-text">
                  {fullName.trim() || 'Nama Siswa'}
                </p>
                <p className="truncate text-sm text-text-muted">
                  {email || 'Email belum tersedia'}
                </p>
              </div>
            </div>
          </section>

          <section
            aria-labelledby="informasi-akun"
            className="rounded-lg border border-border bg-surface p-5"
          >
            <h2
              id="informasi-akun"
              className="text-lg font-semibold text-text"
            >
              Informasi akun
            </h2>
            <dl className="mt-4 space-y-4 text-sm">
              <div>
                <dt className="text-text-muted">Email</dt>
                <dd className="mt-0.5 break-all font-medium text-text">
                  {email || '-'}
                </dd>
                <dd className="mt-1">
                  <Badge tone={emailVerified ? 'success' : 'warning'}>
                    {emailVerified ? (
                      <CheckCircle
                        size={14}
                        className="mr-1"
                        aria-hidden="true"
                      />
                    ) : (
                      <WarningCircle
                        size={14}
                        className="mr-1"
                        aria-hidden="true"
                      />
                    )}
                    {emailVerified
                      ? 'Terverifikasi'
                      : 'Belum terverifikasi'}
                  </Badge>
                </dd>
              </div>
              <div>
                <dt className="text-text-muted">Peran</dt>
                <dd className="mt-0.5 font-medium text-text">
                  Siswa{' '}
                  <span className="font-normal text-text-muted">
                    (tidak dapat diubah)
                  </span>
                </dd>
              </div>
              <div>
                <dt className="text-text-muted">Status akun</dt>
                <dd className="mt-1">
                  <Badge tone="success">
                    <CheckCircle
                      size={14}
                      className="mr-1"
                      aria-hidden="true"
                    />
                    {profile.is_active ? 'Aktif' : 'Nonaktif'}
                  </Badge>
                </dd>
              </div>
            </dl>
            <p className="mt-4 text-xs text-text-muted">
              Email, peran, dan status akun tidak dapat diubah dari halaman ini.
            </p>
          </section>
        </aside>
      </div>
    </div>
  )
}
