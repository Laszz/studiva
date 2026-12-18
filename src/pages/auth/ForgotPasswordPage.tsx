import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { validateEmail } from '../../lib/validation'
import { Input } from '../../components/ui/Input'
import { Button } from '../../components/ui/Button'
import { ROLE_HOME } from '../../types/database'

export default function ForgotPasswordPage() {
  const navigate = useNavigate()
  const { session, profile } = useAuth()

  const [email, setEmail] = useState('')
  const [fieldError, setFieldError] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)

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

    const emailError = validateEmail(email)
    setFieldError(emailError)
    if (emailError) return

    setLoading(true)
    try {
      const { error: authError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      })

      if (authError?.status === 429) {
        setError('Terlalu banyak permintaan. Coba lagi beberapa menit lagi.')
        return
      }
      if (authError) {
        setError('Tautan reset belum bisa dikirim. Coba lagi beberapa saat lagi.')
        return
      }

      setSent(true)
    } catch {
      setError('Tidak dapat terhubung ke server. Periksa koneksi lalu coba lagi.')
    } finally {
      setLoading(false)
    }
  }

  if (sent) {
    return (
      <section className="mx-auto max-w-sm px-4 py-12">
        <h1 className="text-2xl font-semibold text-text">Periksa email kamu</h1>
        <p className="mt-2 text-sm text-text">
          Jika <span className="font-medium">{email.trim()}</span> terdaftar, kami sudah
          mengirim tautan untuk mengatur ulang kata sandi. Periksa inbox dan folder spam.
        </p>
        <p className="mt-2 text-sm text-text-muted">
          Tautan berlaku terbatas. Jika email tidak diterima, tunggu beberapa menit lalu
          coba lagi.
        </p>
        <Link
          to="/masuk"
          className="mt-6 inline-block text-sm font-medium text-primary-strong hover:underline"
        >
          Kembali ke halaman masuk
        </Link>
      </section>
    )
  }

  return (
    <section className="mx-auto max-w-sm px-4 py-12">
      <h1 className="text-2xl font-semibold text-text">Lupa kata sandi</h1>
      <p className="mt-1 text-sm text-text-muted">
        Masukkan email akun Studiva kamu. Kami akan mengirim tautan untuk mengatur ulang
        kata sandi.
      </p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
        <Input
          label="Email"
          type="email"
          autoComplete="email"
          autoFocus
          required
          disabled={loading}
          error={fieldError}
          value={email}
          onChange={(event) => {
            setEmail(event.target.value)
            setFieldError('')
          }}
          onBlur={() => setEmail((value) => value.trim())}
        />
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <Button type="submit" loading={loading} className="w-full">
          Kirim tautan reset
        </Button>
      </form>

      <p className="mt-4 text-sm text-text-muted">
        Ingat kata sandi?{' '}
        <Link to="/masuk" className="font-medium text-primary-strong hover:underline">
          Masuk
        </Link>
      </p>
    </section>
  )
}
