import { useId, type InputHTMLAttributes, type ReactNode } from 'react'

type Props = InputHTMLAttributes<HTMLInputElement> & {
  label: string
  error?: string
  action?: ReactNode
}

export function Input({ label, error, action, id, className = '', ...rest }: Props) {
  const autoId = useId()
  const inputId = id ?? autoId
  const errorId = `${inputId}-error`

  return (
    <label htmlFor={inputId} className="block">
      <span className="mb-1 block text-sm font-medium text-text">{label}</span>
      <span className="relative block">
        <input
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className={`h-11 w-full rounded-md border bg-surface px-3 text-base text-text outline-none transition-colors focus:border-primary-strong ${
            error ? 'border-danger' : 'border-border'
          } ${action ? 'pr-11' : ''} ${className}`}
          {...rest}
        />
        {action && (
          <span className="absolute inset-y-0 right-0 flex items-center pr-1">
            {action}
          </span>
        )}
      </span>
      {error && (
        <span
          id={errorId}
          role="alert"
          className="mt-1 block text-sm text-danger"
        >
          {error}
        </span>
      )}
    </label>
  )
}
