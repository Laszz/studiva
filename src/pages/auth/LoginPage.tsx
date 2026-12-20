import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { GraduationCap } from '@phosphor-icons/react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { validateEmail } from '../../lib/validation'
import { Input } from '../../components/ui/Input'
import { Button } from '../../components/ui/Button'
import { PasswordToggle } from '../../components/ui/PasswordToggle'
import { ROLE_HOME } from '../../types/database'

type Notice = { notice?: string; email?: string; from?: string }

export default function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { session, profile } = useAuth()
  const notice = location.state as Notice | null
  const from =
    typeof notice?.from === 'string' &&
    notice.from.startsWith('/') &&
    !notice.from.startsWith('//')
      ? notice.from
      : null

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({})
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [resend, setResend] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle')

  useEffect(() => {
    if (!session || !profile) return
    if (!profile.is_active) {
      void supabase.auth.signOut()
      return
    }
    navigate(
      profile.role === 'student' && from ? from : ROLE_HOME[profile.role],
      { replace: true },
    )
  }, [session, profile, navigate, from])

  const handleResend = async () => {
    if (!notice?.email || resend === 'sending') return
    setResend('sending')
    const { error: resendError } = await supabase.auth.resend({
      type: 'signup',
      email: notice.email,
      options: { emailRedirectTo: `${window.location.origin}/masuk` },
    })
    setResend(resendError ? 'failed' : 'sent')
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (loading) return
    setError('')

    const nextErrors = {
      email: validateEmail(email),
      password: password ? '' : 'Kata sandi wajib diisi.',
    }
    setErrors(nextErrors)
    if (nextErrors.email || nextErrors.password) return

    setLoading(true)
    try {
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      })

      if (authError) {
        setError(
          authError.status === 429
            ? 'Terlalu banyak percobaan masuk. Coba lagi beberapa saat lagi.'
            : 'Email atau kata sandi salah.',
        )
        return
      }

      const { data: active } = await supabase.rpc('is_active_user')
      if (active === false) {
        await supabase.auth.signOut()
        setError('Akun kamu dinonaktifkan. Hubungi admin Studiva.')
      }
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
      <section className="relative mx-auto grid w-full max-w-4xl overflow-hidden rounded-xl border border-border bg-surface shadow-[0_24px_70px_rgba(31,41,55,0.12)] lg:min-h-[600px] lg:grid-cols-[1.08fr_0.92fr]">
        <div className="auth-form flex items-center bg-surface px-6 py-10 sm:px-10 lg:px-12 lg:py-8">
          <div className="mx-auto w-full max-w-sm">
            <span
              className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary-strong"
              aria-hidden="true"
            >
              <GraduationCap size={24} />
            </span>
            <h1 className="mt-4 text-3xl font-semibold tracking-tight text-text">
              Masuk
            </h1>
            <p className="mt-1 text-sm text-text-muted">
              Gunakan akun Studiva kamu untuk melanjutkan.
            </p>

            {notice?.notice && (
              <div className="mt-4 rounded-md border border-info/30 bg-info/5 p-3 text-sm text-text">
                <p>{notice.notice}</p>
                {notice.email && (
                  <button
                    type="button"
                    onClick={handleResend}
                    disabled={resend === 'sending' || resend === 'sent'}
                    className="mt-2 font-medium text-primary-strong hover:underline disabled:opacity-60 disabled:no-underline"
                  >
                    {resend === 'sent'
                      ? 'Email verifikasi terkirim ulang.'
                      : resend === 'failed'
                        ? 'Gagal mengirim ulang. Coba lagi.'
                        : resend === 'sending'
                          ? 'Mengirim...'
                          : 'Kirim ulang email verifikasi'}
                  </button>
                )}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
              <Input
                label="Email"
                type="email"
                autoComplete="email"
                autoFocus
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
              <Input
                label="Kata sandi"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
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
              <div className="text-right">
                <Link
                  to="/lupa-password"
                  className="text-sm font-medium text-primary-strong hover:underline"
                >
                  Lupa kata sandi?
                </Link>
              </div>
              {error && (
                <p role="alert" className="text-sm text-danger">
                  {error}
                </p>
              )}
              <Button type="submit" loading={loading} className="w-full">
                Masuk
              </Button>
            </form>
          </div>
        </div>

        <div className="auth-promo relative hidden min-h-[300px] flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-primary-strong via-[#34526c] to-[#22384d] px-6 py-12 text-center text-white sm:px-10 lg:flex lg:rounded-xl lg:px-12 lg:py-14">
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
            Untuk siswa SMP &amp; SMA
          </span>
          <h2 className="relative mt-5 text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
            Belum punya akun?
          </h2>
          <p className="relative mt-3 max-w-xs text-sm leading-relaxed text-white/80 sm:text-base">
            Buat akun Siswa gratis untuk mulai mengikuti kursus dan memantau
            progres belajarmu.
          </p>
          <Link
            to="/daftar"
            viewTransition
            className="relative mt-7 inline-flex h-11 items-center justify-center gap-2 rounded-md border border-white/60 bg-white/10 px-6 text-sm font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:bg-white hover:text-primary-strong focus-visible:outline-accent"
          >
            Daftar sekarang
          </Link>
        </div>
      </section>
    </div>
  )
}
