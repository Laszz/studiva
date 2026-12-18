import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import type { AuthError } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { validateNewPassword } from '../../lib/validation'
import { Input } from '../../components/ui/Input'
import { Button } from '../../components/ui/Button'
import { PasswordToggle } from '../../components/ui/PasswordToggle'

type FieldErrors = { password?: string; confirm?: string }

function mapUpdateError(error: AuthError): string {
  if (error.code === 'weak_password' || error.code === 'validation_failed') {
    return 'Kata sandi terlalu lemah. Gunakan minimal 8 karakter berisi huruf dan angka.'
  }
  if (error.code === 'same_password') {
    return 'Kata sandi baru tidak boleh sama dengan kata sandi lama.'
  }
  if (error.status === 429) {
    return 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.'
  }
  return 'Kata sandi gagal diperbarui. Tautan mungkin sudah kedaluwarsa; minta tautan baru.'
}

export default function ResetPasswordPage() {
  const navigate = useNavigate()
  const { session, loading, recovery } = useAuth()

  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (submitting) return
    setError('')

    const nextErrors: FieldErrors = {
      password: validateNewPassword(password),
      confirm: !confirm
        ? 'Konfirmasi kata sandi wajib diisi.'
        : confirm !== password
          ? 'Konfirmasi kata sandi tidak cocok.'
          : '',
    }
    setErrors(nextErrors)
    if (nextErrors.password || nextErrors.confirm) return

    setSubmitting(true)
    try {
      const { error: authError } = await supabase.auth.updateUser({ password })
      if (authError) {
        setError(mapUpdateError(authError))
        return
      }

      await supabase.auth.signOut()
      navigate('/masuk', {
        replace: true,
        state: {
          notice: 'Kata sandi berhasil diperbarui. Silakan masuk dengan kata sandi baru.',
        },
      })
    } catch {
      setError('Tidak dapat terhubung ke server. Periksa koneksi lalu coba lagi.')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <section className="mx-auto max-w-sm px-4 py-12">
        <p className="text-sm text-text-muted">Memeriksa tautan reset...</p>
      </section>
    )
  }

  if (!recovery || !session) {
    return (
      <section className="mx-auto max-w-sm px-4 py-12">
        <h1 className="text-2xl font-semibold text-text">Tautan tidak valid</h1>
        <p className="mt-2 text-sm text-text">
          Tautan reset kata sandi tidak valid atau sudah kedaluwarsa. Minta tautan baru
          untuk melanjutkan.
        </p>
        <Link
          to="/lupa-password"
          className="mt-6 inline-block text-sm font-medium text-primary-strong hover:underline"
        >
          Minta tautan reset baru
        </Link>
      </section>
    )
  }

  return (
    <section className="mx-auto max-w-sm px-4 py-12">
      <h1 className="text-2xl font-semibold text-text">Atur kata sandi baru</h1>
      <p className="mt-1 text-sm text-text-muted">
        Buat kata sandi baru untuk akun {session.user.email}.
      </p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
        <div>
          <Input
            label="Kata sandi baru"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            autoFocus
            required
            disabled={submitting}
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
                disabled={submitting}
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
          disabled={submitting}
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
              disabled={submitting}
            />
          }
        />
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <Button type="submit" loading={submitting} className="w-full">
          Simpan kata sandi
        </Button>
      </form>
    </section>
  )
}
