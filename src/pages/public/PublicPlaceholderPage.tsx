export default function PublicPlaceholderPage({
  title,
  description,
}: {
  title: string
  description: string
}) {
  return (
    <div className="px-4 py-8">
      <section className="mx-auto max-w-xl rounded-lg border border-border bg-surface p-8 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary-strong">
          Studiva
        </p>
        <h1 className="mt-2 text-2xl font-semibold text-text">{title}</h1>
        <p className="mt-2 text-sm leading-relaxed text-text-muted">
          {description}
        </p>
      </section>
    </div>
  )
}
