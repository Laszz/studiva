import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { GraduationCap } from '@phosphor-icons/react'
import type { AuthError } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { validateEmail, validateNewPassword } from '../../lib/validation'
import { Input } from '../../components/ui/Input'
import { Button } from '../../components/ui/Button'
import { PasswordToggle } from '../../components/ui/PasswordToggle'
import { ROLE_HOME } from '../../types/database'

type FieldErrors = {
  name?: string
  email?: string
  password?: string
  confirm?: string
}

function mapSignUpError(error: AuthError): string {
  if (
    error.code === 'user_already_exists' ||
    /already registered|already exists/i.test(error.message)
  ) {
    return 'Email sudah terdaftar. Silakan masuk atau gunakan email lain.'
  }
  if (error.code === 'email_address_invalid') {
    return 'Email tidak valid atau domainnya tidak dapat menerima pesan. Periksa kembali alamat email kamu.'
  }
  if (error.code === 'over_email_send_rate_limit') {
    return 'Email verifikasi belum bisa dikirim karena batas pengiriman. Coba lagi beberapa menit lagi.'
  }
  if (error.code === 'signup_disabled') {
    return 'Pendaftaran sedang dinonaktifkan. Hubungi admin Studiva.'
  }
  if (error.code === 'weak_password' || error.code === 'validation_failed') {
    return 'Kata sandi terlalu lemah. Gunakan minimal 8 karakter berisi huruf dan angka.'
  }
  if (error.status === 429) {
    return 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.'
  }
  return 'Pendaftaran gagal. Periksa kembali data kamu lalu coba lagi.'
}

export default function RegisterPage() {
  const navigate = useNavigate()
  const { session, profile } = useAuth()

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!session || !profile) return
    if (!profile.is_active) {
      void supabase.auth.signOut()
      return
    }
    navigate(ROLE_HOME[profile.role], { replace: true })
  }, [session, profile, navigate])

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (loading) return
    setError('')

    const nextErrors: FieldErrors = {}
    if (!name.trim()) {
      nextErrors.name = 'Nama wajib diisi.'
    } else if (name.trim().length < 2) {
      nextErrors.name = 'Nama minimal 2 karakter.'
    }
    nextErrors.email = validateEmail(email)
    nextErrors.password = validateNewPassword(password)
    if (!confirm) {
      nextErrors.confirm = 'Konfirmasi kata sandi wajib diisi.'
    } else if (confirm !== password) {
      nextErrors.confirm = 'Konfirmasi kata sandi tidak cocok.'
    }

    setErrors(nextErrors)
    if (Object.values(nextErrors).some(Boolean)) return

    setLoading(true)
    try {
      const { data, error: authError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { full_name: name.trim() },
          emailRedirectTo: `${window.location.origin}/masuk`,
        },
      })

      if (authError) {
        setError(mapSignUpError(authError))
        return
      }

      if (data.user?.identities?.length === 0) {
        setError('Email sudah terdaftar. Silakan masuk atau gunakan email lain.')
        return
      }

      if (data.session) {
        navigate('/siswa', { replace: true })
        return
      }

      navigate('/masuk', {
        replace: true,
        state: {
          notice: `Pendaftaran berhasil. Tautan verifikasi dikirim ke ${email.trim()}. Buka tautan tersebut, lalu masuk.`,
          email: email.trim(),
        },
      })
    } catch {
      setError('Tidak dapat terhubung ke server. Periksa koneksi lalu coba lagi.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="relative overflow-hidden bg-gradient-to-br from-[#eaf3fb] via-canvas to-white px-4 py-8 sm:py-12">
      <div
        className="pointer-events-none absolute -left-24 top-8 size-72 rounded-full bg-primary/10 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -right-16 bottom-0 size-80 rounded-full bg-accent/25 blur-3xl"
        aria-hidden="true"
      />
      <section className="relative mx-auto grid w-full max-w-4xl overflow-hidden rounded-xl border border-border bg-surface shadow-[0_24px_70px_rgba(31,41,55,0.12)] lg:min-h-[600px] lg:grid-cols-[0.92fr_1.08fr]">
        <div className="auth-form flex items-center bg-surface px-6 py-10 sm:px-10 lg:order-2 lg:px-12 lg:py-8">
          <div className="mx-auto w-full max-w-sm">
            <span
              className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary-strong"
              aria-hidden="true"
            >
              <GraduationCap size={24} />
            </span>
            <h1 className="mt-4 text-3xl font-semibold tracking-tight text-text">
              Daftar
            </h1>
            <p className="mt-1 text-sm text-text-muted">
              Buat akun Siswa Studiva. Gratis dan tanpa pilihan role.
            </p>

            <form onSubmit={handleSubmit} className="mt-5 space-y-3.5" noValidate>
              <Input
                label="Nama lengkap"
                type="text"
                autoComplete="name"
                autoFocus
                required
                maxLength={100}
                disabled={loading}
                error={errors.name}
                value={name}
                onChange={(event) => {
                  setName(event.target.value)
                  setErrors((prev) => ({ ...prev, name: undefined }))
                }}
              />
              <Input
                label="Email"
                type="email"
                autoComplete="email"
                required
                disabled={loading}
                error={errors.email}
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value)
                  setErrors((prev) => ({ ...prev, email: undefined }))
                }}
                onBlur={() => setEmail((value) => value.trim())}
              />
              <div>
                <Input
                  label="Kata sandi"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  disabled={loading}
                  error={errors.password}
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value)
                    setErrors((prev) => ({ ...prev, password: undefined }))
                  }}
                  action={
                    <PasswordToggle
                      shown={showPassword}
                      onToggle={() => setShowPassword((value) => !value)}
                      disabled={loading}
                    />
                  }
                />
                <p className="mt-1 text-xs text-text-muted">
                  Minimal 8 karakter, gabungkan huruf dan angka.
                </p>
              </div>
              <Input
                label="Konfirmasi kata sandi"
                type={showConfirm ? 'text' : 'password'}
                autoComplete="new-password"
                required
                disabled={loading}
                error={errors.confirm}
                value={confirm}
                onChange={(event) => {
                  setConfirm(event.target.value)
                  setErrors((prev) => ({ ...prev, confirm: undefined }))
                }}
                action={
                  <PasswordToggle
                    shown={showConfirm}
                    onToggle={() => setShowConfirm((value) => !value)}
                    disabled={loading}
                  />
                }
              />
              {error && (
                <p role="alert" className="text-sm text-danger">
                  {error}
                </p>
              )}
              <Button type="submit" loading={loading} className="w-full">
                Daftar
              </Button>
              <p className="text-xs leading-relaxed text-text-muted">
                Pelajari bagaimana Studiva mengelola data kamu di{' '}
                <Link
                  to="/kebijakan-privasi"
                  className="font-medium text-primary-strong underline-offset-4 hover:underline"
                >
                  Kebijakan Privasi
                </Link>
                .
              </p>
            </form>
          </div>
        </div>

        <div className="auth-promo relative hidden min-h-[300px] flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-primary-strong via-[#34526c] to-[#22384d] px-6 py-12 text-center text-white sm:px-10 lg:order-1 lg:flex lg:rounded-xl lg:px-12 lg:py-14">
          <div
            className="pointer-events-none absolute -right-16 -top-16 size-64 rounded-full bg-accent/25 blur-3xl"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -bottom-20 -left-16 size-64 rounded-full bg-primary/40 blur-3xl"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute right-6 top-6 size-24 opacity-30 [background-image:radial-gradient(#ffffff_1.5px,transparent_1.5px)] [background-size:12px_12px]"
            aria-hidden="true"
          />
          <span className="relative rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-white/90">
            Sudah terdaftar?
          </span>
          <h2 className="relative mt-5 text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
            Sudah punya akun?
          </h2>
          <p className="relative mt-3 max-w-xs text-sm leading-relaxed text-white/80 sm:text-base">
            Masuk ke akun Studiva kamu untuk melanjutkan kursus, kuis, dan
            progres belajar.
          </p>
          <Link
            to="/masuk"
            viewTransition
            className="relative mt-7 inline-flex h-11 items-center justify-center gap-2 rounded-md border border-white/60 bg-white/10 px-6 text-sm font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:bg-white hover:text-primary-strong focus-visible:outline-accent"
          >
            Masuk sekarang
          </Link>
        </div>
      </section>
    </div>
  )
}
