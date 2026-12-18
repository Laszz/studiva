import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { validateEmail } from '../../lib/validation'
import { Input } from '../../components/ui/Input'
import { Button } from '../../components/ui/Button'
import { PasswordToggle } from '../../components/ui/PasswordToggle'
import { ROLE_HOME } from '../../types/database'

type Notice = { notice?: string; email?: string }

export default function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { session, profile } = useAuth()
  const notice = location.state as Notice | null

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
    navigate(ROLE_HOME[profile.role], { replace: true })
  }, [session, profile, navigate])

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
    <section className="mx-auto max-w-sm px-4 py-12">
      <h1 className="text-2xl font-semibold text-text">Masuk</h1>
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

      <p className="mt-4 text-sm text-text-muted">
        Belum punya akun?{' '}
        <Link to="/daftar" className="font-medium text-primary-strong hover:underline">
          Daftar
        </Link>
      </p>
    </section>
  )
}
