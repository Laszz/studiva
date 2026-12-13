export function Spinner({
  label = 'Memuat…',
  className = '',
}: {
  label?: string
  className?: string
}) {
  return (
    <div
      role="status"
      className={`flex items-center gap-2 text-sm text-text-muted ${className}`}
    >
      <span
        className="size-4 animate-spin rounded-full border-2 border-border border-t-primary-strong"
        aria-hidden="true"
      />
      <span>{label}</span>
    </div>
  )
}
