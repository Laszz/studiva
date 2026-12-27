import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { supabase } from '../../lib/supabase'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Spinner } from '../../components/ui/Spinner'

type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info'
type StatusMeta = { label: string; tone: Tone }

type EventRow = {
  id: string
  provider: string
  event_key: string
  external_id: string | null
  payload_reference: string | null
  processed_at: string | null
  processing_status: string
  created_at: string
}

type PaymentLink = {
  id: string
  provider: string
  external_id: string
}

const PAGE_SIZE = 10

const EVENT_STATUS: Record<string, StatusMeta> = {
  received: { label: 'Diterima', tone: 'warning' },
  processed: { label: 'Diproses', tone: 'success' },
  failed: { label: 'Gagal', tone: 'danger' },
}

function getMeta(status: string): StatusMeta {
  return EVENT_STATUS[status] ?? { label: status || '—', tone: 'neutral' }
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

function detailField(
  label: string,
  children: React.ReactNode,
): React.ReactNode {
  return (
    <div key={label} className="min-w-0">
      <dt className="text-xs text-text-muted">{label}</dt>
      <dd className="mt-0.5 break-words text-sm text-text">{children}</dd>
    </div>
  )
}

export default function AdminPaymentEventsPage() {
  const [searchParams] = useSearchParams()
  const [events, setEvents] = useState<EventRow[]>([])
  const [payments, setPayments] = useState<PaymentLink[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [search, setSearch] = useState(
    () => searchParams.get('external_id') ?? '',
  )
  const [statusFilter, setStatusFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [expandedId, setExpandedId] = useState<string | null>(null)

  useEffect(() => {
    let active = true

    const load = async () => {
      setLoading(true)
      setLoadError('')
      try {
        const [eventsResult, paymentsResult] = await Promise.all([
          supabase
            .from('payment_events')
            .select(
              'id, provider, event_key, external_id, payload_reference, processed_at, processing_status, created_at',
            )
            .order('created_at', { ascending: false }),
          supabase
            .from('payments')
            .select('id, provider, external_id')
            .not('external_id', 'is', null),
        ])

        if (!active) return
        if (eventsResult.error || paymentsResult.error) {
          setLoadError('Payment events gagal dimuat. Coba lagi.')
          return
        }
        setEvents((eventsResult.data ?? []) as unknown as EventRow[])
        setPayments((paymentsResult.data ?? []) as unknown as PaymentLink[])
      } catch {
        if (active) setLoadError('Payment events gagal dimuat. Coba lagi.')
      } finally {
        if (active) setLoading(false)
      }
    }

    void load()
    return () => {
      active = false
    }
  }, [reloadKey])

  const paymentByExternalId = useMemo(() => {
    const map = new Map<string, PaymentLink>()
    for (const payment of payments) {
      if (payment.external_id) {
        map.set(`${payment.provider}:${payment.external_id}`, payment)
      }
    }
    return map
  }, [payments])

  const normalizedSearch = search.trim().toLowerCase()
  const filtered = useMemo(
    () =>
      events.filter((event) => {
        if (
          statusFilter !== 'all' &&
          event.processing_status !== statusFilter
        ) {
          return false
        }
        if (
          normalizedSearch &&
          !(event.external_id ?? '').toLowerCase().includes(normalizedSearch)
        ) {
          return false
        }
        return true
      }),
    [events, normalizedSearch, statusFilter],
  )

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const visible = filtered.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  )

  const resetFilters = () => {
    setSearch('')
    setStatusFilter('all')
    setPage(1)
  }

  const transactionPath = (payment: PaymentLink) =>
    `/admin/transaksi?tab=payments&external_id=${encodeURIComponent(payment.external_id)}`

  if (loading) {
    return <Spinner label="Memuat payment events…" />
  }

  const header = (
    <div>
      <h1 className="text-2xl font-semibold text-text">Payment events</h1>
      <p className="mt-1 text-sm text-text-muted">
        Tinjau notifikasi gateway untuk rekonsiliasi transaksi. Halaman ini
        hanya baca.
      </p>
    </div>
  )

  if (loadError) {
    return (
      <div className="space-y-4">
        {header}
        <p role="alert" className="text-sm text-danger">
          {loadError}
        </p>
        <Button
          variant="secondary"
          onClick={() => setReloadKey((value) => value + 1)}
        >
          Coba lagi
        </Button>
      </div>
    )
  }

  const renderDetail = (event: EventRow) => {
    const relatedPayment = event.external_id
      ? paymentByExternalId.get(`${event.provider}:${event.external_id}`)
      : undefined

    return (
      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {detailField(
          'ID Event',
          <span className="break-all font-mono text-xs">{event.id}</span>,
        )}
        {detailField('Provider', event.provider)}
        {detailField(
          'External ID',
          <span className="break-all font-mono text-xs">
            {event.external_id ?? '—'}
          </span>,
        )}
        {detailField(
          'Status proses',
          <Badge tone={getMeta(event.processing_status).tone}>
            {getMeta(event.processing_status).label}
          </Badge>,
        )}
        {detailField('Diterima', formatDateTime(event.created_at))}
        {detailField('Diproses', formatDateTime(event.processed_at))}
        {detailField(
          'Event key',
          <span className="break-all font-mono text-xs">{event.event_key}</span>,
        )}
        {detailField(
          'Referensi payload (SHA-256)',
          <>
            <span className="break-all font-mono text-xs">
              {event.payload_reference ?? '—'}
            </span>
            <span className="mt-1 block text-xs text-text-muted">
              Hanya hash referensi yang disimpan; payload mentah dan secret
              gateway tidak ditampilkan.
            </span>
          </>,
        )}
        {detailField(
          'Bukti idempotensi',
          <>
            <Badge tone="success">Event key unik</Badge>
            <span className="mt-1 block text-xs text-text-muted">
              Kombinasi provider dan event key unik di database; callback
              duplikat tidak membuat event baru.
            </span>
          </>,
        )}
        {detailField(
          'Transaksi terkait',
          relatedPayment ? (
            <Link
              to={transactionPath(relatedPayment)}
              className="font-medium text-primary-strong hover:underline"
            >
              Lihat transaksi terkait
            </Link>
          ) : (
            'Transaksi terkait tidak ditemukan'
          ),
        )}
      </dl>
    )
  }

  return (
    <div className="space-y-6">
      {header}

      <p className="text-sm text-text-muted">
        Setiap event diidentifikasi unik oleh kombinasi provider dan event key.
        Callback duplikat diabaikan oleh database.
      </p>

      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_14rem]">
        <label htmlFor="cari-payment-events" className="block">
          <span className="mb-1 block text-sm font-medium text-text">
            Cari external ID
          </span>
          <input
            id="cari-payment-events"
            type="search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              setPage(1)
            }}
            placeholder="Masukkan external ID"
            className="h-11 w-full rounded-md border border-border bg-surface px-3 text-base text-text outline-none transition-colors focus:border-primary-strong"
          />
        </label>
        <label htmlFor="filter-status-payment-events" className="block">
          <span className="mb-1 block text-sm font-medium text-text">
            Status proses
          </span>
          <select
            id="filter-status-payment-events"
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value)
              setPage(1)
            }}
            className="h-11 w-full rounded-md border border-border bg-surface px-3 text-base text-text outline-none transition-colors focus:border-primary-strong"
          >
            <option value="all">Semua status</option>
            {Object.entries(EVENT_STATUS).map(([value, meta]) => (
              <option key={value} value={value}>
                {meta.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {(search || statusFilter !== 'all') && (
        <Button variant="ghost" size="sm" onClick={resetFilters}>
          Reset filter
        </Button>
      )}

      {events.length === 0 ? (
        <EmptyState
          title="Belum ada payment events"
          description="Notifikasi gateway yang diterima akan tampil di sini."
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="Tidak ada payment events yang cocok"
          description="Coba ubah external ID atau filter status."
        />
      ) : (
        <ul className="space-y-2">
          {visible.map((event) => {
            const meta = getMeta(event.processing_status)
            const expanded = expandedId === event.id
            const detailId = `detail-event-${event.id}`
            return (
              <li
                key={event.id}
                className="rounded-lg border border-border bg-surface p-4"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <p className="break-words font-medium text-text">
                      {event.external_id ?? 'Tanpa external ID'}
                    </p>
                    <p className="break-words text-sm text-text-muted">
                      {event.provider} · {formatDateTime(event.created_at)}
                    </p>
                    <p className="break-all font-mono text-xs text-text-muted">
                      Event key: {event.event_key}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={meta.tone}>{meta.label}</Badge>
                    </div>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="shrink-0 self-start"
                    aria-expanded={expanded}
                    aria-controls={expanded ? detailId : undefined}
                    onClick={() =>
                      setExpandedId((current) =>
                        current === event.id ? null : event.id,
                      )
                    }
                  >
                    {expanded ? 'Tutup detail' : 'Lihat detail'}
                  </Button>
                </div>
                {expanded && (
                  <div
                    id={detailId}
                    className="mt-4 border-t border-border pt-4"
                  >
                    {renderDetail(event)}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {filtered.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-text-muted">
          <p>
            Menampilkan {(currentPage - 1) * PAGE_SIZE + 1}–
            {Math.min(currentPage * PAGE_SIZE, filtered.length)} dari{' '}
            {filtered.length}
          </p>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={currentPage <= 1}
              onClick={() => setPage((value) => Math.max(1, value - 1))}
            >
              Sebelumnya
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={currentPage >= pageCount}
              onClick={() =>
                setPage((value) => Math.min(pageCount, value + 1))
              }
            >
              Berikutnya
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
