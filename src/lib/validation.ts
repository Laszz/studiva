const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function validateEmail(email: string): string {
  const value = email.trim()
  if (!value) return 'Email wajib diisi.'
  if (!EMAIL_PATTERN.test(value)) {
    return 'Format email tidak valid. Contoh: nama@contoh.com'
  }
  return ''
}

export function validateNewPassword(password: string): string {
  if (!password) return 'Kata sandi wajib diisi.'
  if (password.length < 8) return 'Kata sandi minimal 8 karakter.'
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return 'Kata sandi harus mengandung huruf dan angka.'
  }
  return ''
}
