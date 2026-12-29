import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Spinner } from '../../components/ui/Spinner'

type AuditLogRow = {
  id: string
  actor_user_id: string | null
  actor_name: string
  actor_email: string | null
  action: string
  entity_type: string
  entity_id: string | null
  metadata: Record<string, unknown>
  created_at: string
}

type ActorOption = { id: string; label: string }

type AuditLogResponse = {
  items: AuditLogRow[]
  total: number
  page: number
  page_size: number
  total_pages: number
  filters: {
    actors: ActorOption[]
    actions: string[]
    entities: string[]
  }
}

type Filters = {
  actor: string
  action: string
  entity: string
  from: string
  to: string
}

const PAGE_SIZE = 10
const EMPTY_RESPONSE: AuditLogResponse = {
  items: [],
  total: 0,
  page: 1,
  page_size: PAGE_SIZE,
  total_pages: 0,
  filters: { actors: [], actions: [], entities: [] },
}

const actionLabels: Record<string, string> = {
  set_role: 'Ubah role',
  set_active: 'Ubah status akun',
  review_course: 'Review kursus',
  course_deactivated: 'Nonaktifkan kursus',
  payment_flag_review: 'Tandai pembayaran review',
  payment_clear_review: 'Hapus tanda review pembayaran',
  refund_record: 'Catat refund',
  refund_complete: 'Selesaikan refund',
  review_hide: 'Sembunyikan ulasan',
  review_restore: 'Tampilkan ulasan',
  certificate_correct: 'Koreksi sertifikat',
}

const entityLabels: Record<string, string> = {
  profile: 'Pengguna',
  course: 'Kursus',
  payment: 'Pembayaran',
  refund: 'Refund',
  review: 'Ulasan',
  certificate: 'Sertifikat',
}

const metadataLabels: Record<string, string> = {
  role: 'Role',
  is_active: 'Status aktif',
  decision: 'Keputusan',
  notes: 'Catatan',
  note: 'Catatan',
  reason: 'Alasan',
  previous_reason: 'Alasan sebelumnya',
  previous_note: 'Catatan sebelumnya',
  payment_id: 'ID pembayaran',
  order_id: 'ID order',
  subscription_id: 'ID langganan',
  user_id: 'ID pengguna',
  course_id: 'ID kursus',
  review_id: 'ID ulasan',
  certificate_id: 'ID sertifikat',
  target_type: 'Jenis target',
  amount: 'Nominal',
  currency: 'Mata uang',
  status: 'Status',
  previous_status: 'Status sebelumnya',
  payment_status: 'Status pembayaran',
  provider_status: 'Status provider',
  gateway_status: 'Status gateway',
  gateway_note_unchanged: 'Catatan gateway tidak diubah',
  access_revoked_count: 'Akses dicabut',
  refund_date: 'Tanggal refund',
  rating: 'Rating',
  previous_visible: 'Terlihat sebelumnya',
  visible: 'Terlihat',
  certificate_number: 'Nomor sertifikat',
  previous_certificate_number: 'Nomor sertifikat sebelumnya',
  previous_revoked: 'Dicabut sebelumnya',
  revoked: 'Dicabut',
}

const inputClass =
  'h-11 w-full rounded-md border border-border bg-surface px-3 text-base text-text outline-none transition-colors focus:border-primary-strong'
const emptyFilters: Filters = { actor: '', action: '', entity: '', from: '', to: '' }
const emptyDraftFilters: Filters = emptyFilters

function actionLabel(action: string): string {
  return actionLabels[action] ?? action.replaceAll('_', ' ')
}

function entityLabel(entity: string): string {
  return entityLabels[entity] ?? entity.replaceAll('_', ' ')
}

function metadataLabel(key: string): string {
  return metadataLabels[key] ?? key.replaceAll('_', ' ')
}

function formatDateTimeWib(value: string): string {
  const formatted = new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Jakarta',
  }).format(new Date(value))
  return `${formatted} WIB`
}

function formatMetadataValue(value: unknown): string {
  if (value === null || value === undefined) return '—'
  if (typeof value === 'boolean') return value ? 'Ya' : 'Tidak'
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

function hasActiveFilters(filters: Filters): boolean {
  return Boolean(
    filters.actor || filters.action || filters.entity || filters.from || filters.to,
  )
}

export default function AdminAuditLogPage() {
  const [draft, setDraft] = useState<Filters>(emptyDraftFilters)
  const [filters, setFilters] = useState<Filters>(emptyFilters)
  const [page, setPage] = useState(1)
  const [data, setData] = useState<AuditLogResponse>(EMPTY_RESPONSE)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filterError, setFilterError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let active = true

    const load = async () => {
      setLoading(true)
      setError('')
      try {
        const { data: response, error: rpcError } = await supabase.rpc(
          'admin_list_audit_logs',
          {
            p_actor: filters.actor || null,
            p_action: filters.action || null,
            p_entity_type: filters.entity || null,
            p_from: filters.from || null,
            p_to: filters.to || null,
            p_page: page,
            p_page_size: PAGE_SIZE,
          },
        )
        if (!active) return
        if (rpcError) {
          setError('Audit log gagal dimuat. Coba lagi.')
          return
        }
        const payload = response as AuditLogResponse | null
        if (!payload || !Array.isArray(payload.items) || !payload.filters) {
          setError('Audit log gagal dimuat. Coba lagi.')
          return
        }
        setData(payload)
      } catch {
        if (active) setError('Audit log gagal dimuat. Coba lagi.')
      } finally {
        if (active) setLoading(false)
      }
    }

    void load()
    return () => {
      active = false
    }
  }, [filters, page, reloadKey])

  const applyFilter = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const next: Filters = {
      actor: draft.actor,
      action: draft.action,
      entity: draft.entity,
      from: draft.from,
      to: draft.to,
    }
    if (next.from && next.to && next.from > next.to) {
      setFilterError('Tanggal mulai tidak boleh melebihi tanggal selesai.')
      return
    }
    setFilterError('')
    setPage(1)
    if (
      next.actor === filters.actor &&
      next.action === filters.action &&
      next.entity === filters.entity &&
      next.from === filters.from &&
      next.to === filters.to
    ) {
      setReloadKey((value) => value + 1)
      return
    }
    setFilters(next)
  }

  const resetFilter = () => {
    setFilterError('')
    setDraft(emptyDraftFilters)
    setPage(1)
    if (!hasActiveFilters(filters)) {
      setReloadKey((value) => value + 1)
      return
    }
    setFilters(emptyFilters)
  }

  const actors = data.filters.actors
  const actions = data.filters.actions
  const entities = data.filters.entities
  const totalPages = Math.max(1, data.total_pages)
  const firstItem = data.total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1
  const lastItem = Math.min(page * PAGE_SIZE, data.total)

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold text-text">Audit Log</h1>
          <Badge tone="info">Hanya baca</Badge>
        </div>
        <p className="max-w-2xl text-sm text-text-muted">
          Catatan tindakan administratif penting: aktor, aksi, entitas, metadata
          aman, dan waktu. Catatan tidak dapat diubah atau dihapus dari halaman
          ini.
        </p>
      </div>

      <form
        className="space-y-4 rounded-lg border border-border bg-surface p-4"
        onSubmit={applyFilter}
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          <label htmlFor="audit-aktor" className="block">
            <span className="mb-1 block text-sm font-medium text-text">Aktor</span>
            <select
              id="audit-aktor"
              value={draft.actor}
              onChange={(event) =>
                setDraft((current) => ({ ...current, actor: event.target.value }))
              }
              className={inputClass}
            >
              <option value="">Semua aktor</option>
              {actors.map((actor) => (
                <option key={actor.id} value={actor.id}>
                  {actor.label}
                </option>
              ))}
            </select>
          </label>
          <label htmlFor="audit-aksi" className="block">
            <span className="mb-1 block text-sm font-medium text-text">Aksi</span>
            <select
              id="audit-aksi"
              value={draft.action}
              onChange={(event) =>
                setDraft((current) => ({ ...current, action: event.target.value }))
              }
              className={inputClass}
            >
              <option value="">Semua aksi</option>
              {actions.map((action) => (
                <option key={action} value={action}>
                  {actionLabel(action)} ({action})
                </option>
              ))}
            </select>
          </label>
          <label htmlFor="audit-entitas" className="block">
            <span className="mb-1 block text-sm font-medium text-text">Entitas</span>
            <select
              id="audit-entitas"
              value={draft.entity}
              onChange={(event) =>
                setDraft((current) => ({ ...current, entity: event.target.value }))
              }
              className={inputClass}
            >
              <option value="">Semua entitas</option>
              {entities.map((entity) => (
                <option key={entity} value={entity}>
                  {entityLabel(entity)} ({entity})
                </option>
              ))}
            </select>
          </label>
          <label htmlFor="audit-dari" className="block">
            <span className="mb-1 block text-sm font-medium text-text">
              Tanggal mulai
            </span>
            <input
              id="audit-dari"
              type="date"
              value={draft.from}
              onChange={(event) =>
                setDraft((current) => ({ ...current, from: event.target.value }))
              }
              className={inputClass}
            />
          </label>
          <label htmlFor="audit-sampai" className="block">
            <span className="mb-1 block text-sm font-medium text-text">
              Tanggal selesai
            </span>
            <input
              id="audit-sampai"
              type="date"
              value={draft.to}
              onChange={(event) =>
                setDraft((current) => ({ ...current, to: event.target.value }))
              }
              className={inputClass}
            />
          </label>
        </div>

        {filterError && (
          <p role="alert" className="text-sm text-danger">
            {filterError}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" loading={loading}>
            Terapkan filter
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={loading}
            onClick={resetFilter}
          >
            Reset
          </Button>
          <span className="text-xs text-text-muted">
            Filter tanggal inklusif berdasarkan kalender Asia/Jakarta (WIB).
          </span>
        </div>
      </form>

      {loading ? (
        <Spinner label="Memuat audit log…" />
      ) : error ? (
        <div className="space-y-3">
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
          <Button
            variant="secondary"
            onClick={() => setReloadKey((value) => value + 1)}
          >
            Coba lagi
          </Button>
        </div>
      ) : data.items.length === 0 ? (
        <EmptyState
          title="Tidak ada catatan audit"
          description={
            hasActiveFilters(filters)
              ? 'Coba ubah atau reset filter untuk melihat catatan lain.'
              : 'Tindakan administratif penting akan tercatat di sini.'
          }
        />
      ) : (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm text-text-muted">
              Menampilkan {firstItem}–{lastItem} dari {data.total} catatan
            </p>
            <p className="text-sm text-text-muted">
              Halaman {page} dari {totalPages}
            </p>
          </div>

          <ul className="space-y-3">
            {data.items.map((log) => {
              const metadataEntries = Object.entries(log.metadata ?? {})
              return (
                <li
                  key={log.id}
                  className="rounded-lg border border-border bg-surface p-4"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone="info">{actionLabel(log.action)}</Badge>
                        <span className="text-xs text-text-muted">
                          {log.action}
                        </span>
                      </div>
                      <p className="break-words text-sm text-text">
                        <span className="text-text-muted">Aktor: </span>
                        <span className="font-medium">{log.actor_name}</span>
                        {log.actor_email && (
                          <span className="text-text-muted">
                            {' '}
                            ({log.actor_email})
                          </span>
                        )}
                      </p>
                      <p className="break-all text-sm text-text-muted">
                        Entitas: {entityLabel(log.entity_type)} ({log.entity_type})
                        {log.entity_id ? ` · ${log.entity_id}` : ''}
                      </p>
                    </div>
                    <time
                      dateTime={log.created_at}
                      className="shrink-0 text-xs text-text-muted"
                    >
                      {formatDateTimeWib(log.created_at)}
                    </time>
                  </div>

                  {metadataEntries.length > 0 && (
                    <div className="mt-3 border-t border-border pt-3">
                      <p className="text-xs font-medium text-text-muted">
                        Metadata aman
                      </p>
                      <dl className="mt-2 grid gap-x-4 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
                        {metadataEntries.map(([key, value]) => (
                          <div key={key} className="min-w-0">
                            <dt className="text-xs text-text-muted">
                              {metadataLabel(key)}
                            </dt>
                            <dd className="break-words text-text">
                              {formatMetadataValue(value)}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>

          <nav
            aria-label="Pagination audit log"
            className="flex flex-wrap items-center justify-between gap-3"
          >
            <p className="text-sm text-text-muted">
              Halaman {page} dari {totalPages}
            </p>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={page <= 1 || loading}
                onClick={() => setPage((value) => Math.max(1, value - 1))}
              >
                Sebelumnya
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={page >= totalPages || loading}
                onClick={() => setPage((value) => value + 1)}
              >
                Berikutnya
              </Button>
            </div>
          </nav>
        </>
      )}
    </div>
  )
}
