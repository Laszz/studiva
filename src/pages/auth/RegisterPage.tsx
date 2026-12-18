import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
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
    <section className="mx-auto max-w-sm px-4 py-12">
      <h1 className="text-2xl font-semibold text-text">Daftar</h1>
      <p className="mt-1 text-sm text-text-muted">
        Buat akun Siswa Studiva. Gratis dan tanpa pilihan role.
      </p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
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
      </form>

      <p className="mt-4 text-sm text-text-muted">
        Sudah punya akun?{' '}
        <Link to="/masuk" className="font-medium text-primary-strong hover:underline">
          Masuk
        </Link>
      </p>
    </section>
  )
}
