import { Eye, EyeSlash } from '@phosphor-icons/react'

type Props = {
  shown: boolean
  onToggle: () => void
  disabled?: boolean
}

export function PasswordToggle({ shown, onToggle, disabled }: Props) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onToggle}
      aria-label={shown ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
      className="grid size-9 place-items-center rounded-md text-text-muted transition-colors hover:text-text disabled:opacity-60"
    >
      {shown ? <EyeSlash size={20} /> : <Eye size={20} />}
    </button>
  )
}
