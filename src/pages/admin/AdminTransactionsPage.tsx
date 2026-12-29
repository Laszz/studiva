import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { supabase } from '../../lib/supabase'
import { formatRupiah } from '../../lib/format'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Spinner } from '../../components/ui/Spinner'

type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info'
type StatusMeta = { label: string; tone: Tone }
type TabKey = 'orders' | 'payments' | 'subscriptions'

type PaymentSummary = {
  id: string
  provider: string
  external_id: string | null
  status: string
  provider_status: string | null
  amount: number
  currency: string
  paid_at: string | null
  created_at: string
  needs_review: boolean
  review_reason: string | null
  review_flagged_at: string | null
}

type OrderRow = {
  id: string
  amount: number
  currency: string
  status: string
  expires_at: string | null
  paid_at: string | null
  created_at: string
  updated_at: string
  courses: { title: string } | null
  profiles: { full_name: string | null } | null
  payments: PaymentSummary[]
}

type SubscriptionRow = {
  id: string
  status: string
  started_at: string
  expires_at: string
  created_at: string
  plans: { name: string; price: number; duration_days: number } | null
  profiles: { full_name: string | null } | null
  payments: PaymentSummary[]
}

type PaymentRow = PaymentSummary & {
  order_id: string | null
  subscription_id: string | null
  updated_at: string
  raw_notification_reference: string | null
  orders: { status: string; courses: { title: string } | null } | null
  subscriptions: { status: string; plans: { name: string } | null } | null
  profiles: { full_name: string | null } | null
}

type ReviewResult = {
  payment_id: string
  needs_review: boolean
  review_reason: string | null
  review_flagged_at: string | null
}

type OrderItem = {
  kind: 'order'
  id: string
  status: string
  createdAt: string
  searchText: string
  order: OrderRow
}

type PaymentItem = {
  kind: 'payment'
  id: string
  status: string
  createdAt: string
  searchText: string
  payment: PaymentRow
}

type SubscriptionItem = {
  kind: 'subscription'
  id: string
  status: string
  createdAt: string
  searchText: string
  subscription: SubscriptionRow
}

type TransactionItem = OrderItem | PaymentItem | SubscriptionItem

const PAGE_SIZE = 10
const REVIEW_REASON_MAX = 500
const TABS: { key: TabKey; label: string }[] = [
  { key: 'orders', label: 'Order' },
  { key: 'payments', label: 'Pembayaran' },
  { key: 'subscriptions', label: 'Langganan' },
]

const ORDER_STATUS: Record<string, StatusMeta> = {
  pending: { label: 'Menunggu pembayaran', tone: 'warning' },
  paid: { label: 'Lunas', tone: 'success' },
  expired: { label: 'Kedaluwarsa', tone: 'danger' },
  failed: { label: 'Gagal', tone: 'danger' },
  cancelled: { label: 'Dibatalkan', tone: 'neutral' },
  refund_pending: { label: 'Refund menunggu', tone: 'warning' },
  refunded: { label: 'Refund selesai', tone: 'info' },
}

const PAYMENT_STATUS: Record<string, StatusMeta> = {
  pending: { label: 'Menunggu pembayaran', tone: 'warning' },
  paid: { label: 'Lunas', tone: 'success' },
  expired: { label: 'Kedaluwarsa', tone: 'danger' },
  failed: { label: 'Gagal', tone: 'danger' },
  refund_pending: { label: 'Refund menunggu', tone: 'warning' },
  refunded: { label: 'Refund selesai', tone: 'info' },
}

const SUBSCRIPTION_STATUS: Record<string, StatusMeta> = {
  pending: { label: 'Menunggu pembayaran', tone: 'warning' },
  active: { label: 'Aktif', tone: 'success' },
  expired: { label: 'Kedaluwarsa', tone: 'danger' },
  cancelled: { label: 'Dibatalkan', tone: 'neutral' },
  refund_pending: { label: 'Refund menunggu', tone: 'warning' },
  refunded: { label: 'Refund selesai', tone: 'info' },
}

function getMeta(map: Record<string, StatusMeta>, status: string): StatusMeta {
  return map[status] ?? { label: status || '—', tone: 'neutral' }
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

function formatMoney(amount: number, currency: string): string {
  if (currency === 'IDR') return `${formatRupiah(amount)} (IDR)`
  return `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(amount)} ${currency}`
}

function actionErrorMessage(error: unknown, fallback: string): string {
  const message = (error as { message?: unknown } | null)?.message
  if (typeof message !== 'string' || !message.trim()) return fallback
  if (/failed to fetch|networkerror|network (error|request failed)|load failed/i.test(message)) {
    return 'Tidak dapat terhubung ke server. Coba lagi.'
  }
  return message
}

function DetailField({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-text-muted">{label}</dt>
      <dd className="mt-0.5 break-words text-sm text-text">{children}</dd>
    </div>
  )
}

function paymentEventsPath(externalId: string | null): string {
  return externalId
    ? `/admin/payment-events?external_id=${encodeURIComponent(externalId)}`
    : '/admin/payment-events'
}

export default function AdminTransactionsPage() {
  const [searchParams] = useSearchParams()
  const tabParam = searchParams.get('tab')
  const initialTab: TabKey =
    tabParam === 'payments' || tabParam === 'subscriptions'
      ? tabParam
      : 'orders'

  const [orders, setOrders] = useState<OrderRow[]>([])
  const [payments, setPayments] = useState<PaymentRow[]>([])
  const [subscriptions, setSubscriptions] = useState<SubscriptionRow[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  const [tab, setTab] = useState<TabKey>(initialTab)
  const [search, setSearch] = useState(
    () => searchParams.get('external_id') ?? '',
  )
  const [statusFilter, setStatusFilter] = useState('all')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [page, setPage] = useState(1)
  const [expandedId, setExpandedId] = useState<string | null>(null)

  const [reviewReason, setReviewReason] = useState('')
  const [reviewError, setReviewError] = useState('')
  const [busyPaymentId, setBusyPaymentId] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')

  useEffect(() => {
    let active = true

    const load = async () => {
      setLoading(true)
      setLoadError('')
      try {
        const [orderResult, paymentResult, subscriptionResult] =
          await Promise.all([
            supabase
              .from('orders')
              .select(
                'id, amount, currency, status, expires_at, paid_at, created_at, updated_at, courses(title), profiles(full_name), payments(id, provider, external_id, status, provider_status, amount, currency, paid_at, created_at, needs_review, review_reason, review_flagged_at)',
              )
              .order('created_at', { ascending: false }),
            supabase
              .from('payments')
              .select(
                'id, order_id, subscription_id, provider, external_id, amount, currency, status, provider_status, paid_at, created_at, updated_at, raw_notification_reference, needs_review, review_reason, review_flagged_at, orders(status, courses(title)), subscriptions(status, plans(name)), profiles!payments_user_id_fkey(full_name)',
              )
              .order('created_at', { ascending: false }),
            supabase
              .from('subscriptions')
              .select(
                'id, status, started_at, expires_at, created_at, plans(name, price, duration_days), profiles(full_name), payments(id, provider, external_id, status, provider_status, amount, currency, paid_at, created_at, needs_review, review_reason, review_flagged_at)',
              )
              .order('created_at', { ascending: false }),
          ])

        if (!active) return
        if (orderResult.error || paymentResult.error || subscriptionResult.error) {
          setLoadError('Transaksi gagal dimuat. Coba lagi.')
          return
        }

        setOrders((orderResult.data ?? []) as unknown as OrderRow[])
        setPayments((paymentResult.data ?? []) as unknown as PaymentRow[])
        setSubscriptions(
          (subscriptionResult.data ?? []) as unknown as SubscriptionRow[],
        )
      } catch {
        if (active) setLoadError('Transaksi gagal dimuat. Coba lagi.')
      } finally {
        if (active) setLoading(false)
      }
    }

    void load()
    return () => {
      active = false
    }
  }, [reloadKey])

  const tabCounts: Record<TabKey, number> = {
    orders: orders.length,
    payments: payments.length,
    subscriptions: subscriptions.length,
  }

  const currentItems = useMemo<TransactionItem[]>(() => {
    if (tab === 'orders') {
      return orders.map((order) => ({
        kind: 'order',
        id: order.id,
        status: order.status,
        createdAt: order.created_at,
        searchText: [
          order.id,
          order.courses?.title ?? '',
          order.profiles?.full_name ?? '',
          order.status,
          ...order.payments.flatMap((payment) => [
            payment.id,
            payment.external_id ?? '',
            payment.status,
            payment.provider_status ?? '',
          ]),
        ]
          .join(' ')
          .toLowerCase(),
        order,
      }))
    }

    if (tab === 'payments') {
      return payments.map((payment) => ({
        kind: 'payment',
        id: payment.id,
        status: payment.status,
        createdAt: payment.created_at,
        searchText: [
          payment.id,
          payment.external_id ?? '',
          payment.provider,
          payment.status,
          payment.provider_status ?? '',
          payment.profiles?.full_name ?? '',
          payment.orders?.courses?.title ?? '',
          payment.subscriptions?.plans?.name ?? '',
        ]
          .join(' ')
          .toLowerCase(),
        payment,
      }))
    }

    return subscriptions.map((subscription) => ({
      kind: 'subscription',
      id: subscription.id,
      status: subscription.status,
      createdAt: subscription.created_at,
      searchText: [
        subscription.id,
        subscription.plans?.name ?? '',
        subscription.profiles?.full_name ?? '',
        subscription.status,
        ...subscription.payments.flatMap((payment) => [
          payment.id,
          payment.external_id ?? '',
          payment.status,
          payment.provider_status ?? '',
        ]),
      ]
        .join(' ')
        .toLowerCase(),
      subscription,
    }))
  }, [tab, orders, payments, subscriptions])

  const statusOptions = useMemo(
    () => [...new Set(currentItems.map((item) => item.status))].sort(),
    [currentItems],
  )

  const statusMap =
    tab === 'orders'
      ? ORDER_STATUS
      : tab === 'payments'
        ? PAYMENT_STATUS
        : SUBSCRIPTION_STATUS

  const normalizedSearch = search.trim().toLowerCase()
  const fromTime = fromDate ? new Date(`${fromDate}T00:00:00`).getTime() : null
  const toTime = toDate ? new Date(`${toDate}T23:59:59.999`).getTime() : null
  const dateError =
    fromDate && toDate && fromDate > toDate
      ? 'Tanggal mulai tidak boleh melebihi tanggal akhir.'
      : ''

  const filtered = useMemo(() => {
    if (dateError) return []
    return currentItems.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false
      if (normalizedSearch && !item.searchText.includes(normalizedSearch)) {
        return false
      }
      const time = new Date(item.createdAt).getTime()
      if (fromTime !== null && time < fromTime) return false
      if (toTime !== null && time > toTime) return false
      return true
    })
  }, [
    currentItems,
    statusFilter,
    normalizedSearch,
    fromTime,
    toTime,
    dateError,
  ])

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const visible = filtered.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  )

  const selectTab = (next: TabKey) => {
    setTab(next)
    setStatusFilter('all')
    setPage(1)
    setExpandedId(null)
    setReviewReason('')
    setReviewError('')
    setNotice('')
    setActionError('')
  }

  const resetFilters = () => {
    setSearch('')
    setStatusFilter('all')
    setFromDate('')
    setToDate('')
    setPage(1)
  }

  const toggleDetail = (id: string) => {
    setExpandedId((current) => (current === id ? null : id))
    setReviewReason('')
    setReviewError('')
    setActionError('')
  }

  const applyReviewPatch = (paymentId: string, updated: ReviewResult) => {
    const patch = {
      needs_review: updated.needs_review,
      review_reason: updated.review_reason,
      review_flagged_at: updated.review_flagged_at,
    }
    setPayments((items) =>
      items.map((item) =>
        item.id === paymentId ? { ...item, ...patch } : item,
      ),
    )
    setOrders((items) =>
      items.map((order) => ({
        ...order,
        payments: order.payments.map((payment) =>
          payment.id === paymentId ? { ...payment, ...patch } : payment,
        ),
      })),
    )
    setSubscriptions((items) =>
      items.map((subscription) => ({
        ...subscription,
        payments: subscription.payments.map((payment) =>
          payment.id === paymentId ? { ...payment, ...patch } : payment,
        ),
      })),
    )
  }

  const setPaymentReview = async (paymentId: string, flag: boolean) => {
    setNotice('')
    setActionError('')
    const reason = reviewReason.trim()
    if (flag && !reason) {
      setReviewError('Alasan pemeriksaan wajib diisi.')
      return
    }
    if (reason.length > REVIEW_REASON_MAX) {
      setReviewError(
        `Alasan pemeriksaan maksimal ${REVIEW_REASON_MAX} karakter.`,
      )
      return
    }
    setReviewError('')
    setBusyPaymentId(paymentId)
    try {
      const { data, error: rpcError } = await supabase.rpc(
        'admin_set_payment_review',
        {
          p_payment_id: paymentId,
          p_flag: flag,
          p_reason: flag ? reason : null,
        },
      )
      if (rpcError || !data) {
        setActionError(
          actionErrorMessage(
            rpcError,
            'Tanda pemeriksaan gagal disimpan. Coba lagi.',
          ),
        )
        return
      }
      applyReviewPatch(paymentId, data as ReviewResult)
      setReviewReason('')
      setReviewError('')
      setNotice(
        flag
          ? 'Transaksi ditandai untuk pemeriksaan.'
          : 'Tanda pemeriksaan dibatalkan.',
      )
    } catch {
      setActionError('Tidak dapat terhubung ke server. Coba lagi.')
    } finally {
      setBusyPaymentId(null)
    }
  }

  if (loading) {
    return <Spinner label="Memuat transaksi…" />
  }

  if (loadError) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-text">Transaksi</h1>
            <p className="mt-1 text-sm text-text-muted">
              Periksa order, pembayaran, dan langganan platform.
            </p>
          </div>
          <Link
            to="/bantuan"
            className="text-sm font-medium text-primary-strong underline-offset-4 hover:underline"
          >
            Buka halaman Bantuan
          </Link>
        </div>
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

  const renderRelatedPayments = (items: PaymentSummary[]) => {
    if (items.length === 0) {
      return (
        <p className="text-sm text-text-muted">Belum ada pembayaran terkait.</p>
      )
    }
    return (
      <ul className="space-y-2">
        {items.map((payment) => {
          const meta = getMeta(PAYMENT_STATUS, payment.status)
          return (
            <li
              key={payment.id}
              className="flex flex-col gap-2 rounded-md border border-border bg-canvas p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="break-all font-mono text-xs text-text">
                    {payment.external_id ?? payment.id}
                  </span>
                  <Badge tone={meta.tone}>{meta.label}</Badge>
                  {payment.needs_review && (
                    <Badge tone="warning">Perlu pemeriksaan</Badge>
                  )}
                </div>
                <p className="text-xs text-text-muted">
                  {formatMoney(payment.amount, payment.currency)} ·{' '}
                  {formatDateTime(payment.created_at)}
                </p>
              </div>
              <Link
                to={paymentEventsPath(payment.external_id)}
                className="shrink-0 text-sm font-medium text-primary-strong hover:underline"
              >
                Lihat payment events
              </Link>
            </li>
          )
        })}
      </ul>
    )
  }

  const renderOrderDetail = (order: OrderRow) => (
    <div className="space-y-5">
      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <DetailField label="ID Order">
          <span className="break-all font-mono text-xs">{order.id}</span>
        </DetailField>
        <DetailField label="Siswa">
          {order.profiles?.full_name ?? 'Tanpa nama'}
        </DetailField>
        <DetailField label="Kursus">
          {order.courses?.title ?? 'Tidak tersedia'}
        </DetailField>
        <DetailField label="Status order">
          <Badge tone={getMeta(ORDER_STATUS, order.status).tone}>
            {getMeta(ORDER_STATUS, order.status).label}
          </Badge>
        </DetailField>
        <DetailField label="Nominal dan mata uang">
          {formatMoney(order.amount, order.currency)}
        </DetailField>
        <DetailField label="Dibuat">{formatDateTime(order.created_at)}</DetailField>
        <DetailField label="Kedaluwarsa">
          {formatDateTime(order.expires_at)}
        </DetailField>
        <DetailField label="Dibayar">{formatDateTime(order.paid_at)}</DetailField>
        <DetailField label="Diperbarui">
          {formatDateTime(order.updated_at)}
        </DetailField>
      </dl>
      <section aria-label="Pembayaran terkait order" className="space-y-2">
        <h3 className="text-sm font-medium text-text">Pembayaran terkait</h3>
        {renderRelatedPayments(order.payments)}
      </section>
    </div>
  )

  const renderSubscriptionDetail = (subscription: SubscriptionRow) => (
    <div className="space-y-5">
      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <DetailField label="ID Langganan">
          <span className="break-all font-mono text-xs">
            {subscription.id}
          </span>
        </DetailField>
        <DetailField label="Siswa">
          {subscription.profiles?.full_name ?? 'Tanpa nama'}
        </DetailField>
        <DetailField label="Paket">
          {subscription.plans?.name ?? 'Tidak tersedia'}
        </DetailField>
        <DetailField label="Status langganan">
          <Badge tone={getMeta(SUBSCRIPTION_STATUS, subscription.status).tone}>
            {getMeta(SUBSCRIPTION_STATUS, subscription.status).label}
          </Badge>
        </DetailField>
        <DetailField label="Harga paket">
          {subscription.plans
            ? formatMoney(subscription.plans.price, 'IDR')
            : '—'}
        </DetailField>
        <DetailField label="Durasi paket">
          {subscription.plans
            ? `${subscription.plans.duration_days} hari`
            : '—'}
        </DetailField>
        <DetailField label="Dibuat">
          {formatDateTime(subscription.created_at)}
        </DetailField>
        <DetailField label="Mulai">
          {formatDateTime(subscription.started_at)}
        </DetailField>
        <DetailField label="Berakhir">
          {formatDateTime(subscription.expires_at)}
        </DetailField>
      </dl>
      <section aria-label="Pembayaran terkait langganan" className="space-y-2">
        <h3 className="text-sm font-medium text-text">Pembayaran terkait</h3>
        {renderRelatedPayments(subscription.payments)}
      </section>
    </div>
  )

  const renderPaymentDetail = (payment: PaymentRow) => {
    const sourceLabel = payment.orders
      ? payment.orders.courses?.title ?? 'Kursus tidak tersedia'
      : payment.subscriptions
        ? payment.subscriptions.plans?.name ?? 'Paket tidak tersedia'
        : '—'
    const sourceStatus = payment.orders
      ? getMeta(ORDER_STATUS, payment.orders.status)
      : payment.subscriptions
        ? getMeta(SUBSCRIPTION_STATUS, payment.subscriptions.status)
        : null
    const busy = busyPaymentId === payment.id

    return (
      <div className="space-y-5">
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <DetailField label="ID Pembayaran">
            <span className="break-all font-mono text-xs">{payment.id}</span>
          </DetailField>
          <DetailField label="External ID">
            <span className="break-all font-mono text-xs">
              {payment.external_id ?? '—'}
            </span>
          </DetailField>
          <DetailField label="Siswa">
            {payment.profiles?.full_name ?? 'Tanpa nama'}
          </DetailField>
          <DetailField label="Sumber transaksi">
            {sourceLabel}
          </DetailField>
          <DetailField label="Status pembayaran">
            <Badge tone={getMeta(PAYMENT_STATUS, payment.status).tone}>
              {getMeta(PAYMENT_STATUS, payment.status).label}
            </Badge>
          </DetailField>
          <DetailField label="Status gateway">
            {payment.provider_status ?? '—'}
          </DetailField>
          <DetailField label="Status order/langganan">
            {sourceStatus ? (
              <Badge tone={sourceStatus.tone}>{sourceStatus.label}</Badge>
            ) : (
              '—'
            )}
          </DetailField>
          <DetailField label="Nominal dan mata uang">
            {formatMoney(payment.amount, payment.currency)}
          </DetailField>
          <DetailField label="Provider">
            {payment.provider} · Sandbox
          </DetailField>
          <DetailField label="Dibuat">
            {formatDateTime(payment.created_at)}
          </DetailField>
          <DetailField label="Diperbarui">
            {formatDateTime(payment.updated_at)}
          </DetailField>
          <DetailField label="Dibayar">
            {formatDateTime(payment.paid_at)}
          </DetailField>
          <DetailField label="Referensi notifikasi">
            <span className="break-all text-xs">
              {payment.raw_notification_reference ?? '—'}
            </span>
          </DetailField>
          <DetailField label="ID Order">
            <span className="break-all font-mono text-xs">
              {payment.order_id ?? '—'}
            </span>
          </DetailField>
          <DetailField label="ID Langganan">
            <span className="break-all font-mono text-xs">
              {payment.subscription_id ?? '—'}
            </span>
          </DetailField>
        </dl>

        <Link
          to={paymentEventsPath(payment.external_id)}
          className="inline-flex text-sm font-medium text-primary-strong hover:underline"
        >
          Lihat payment events
        </Link>

        <section
          aria-label="Pemeriksaan transaksi"
          className="space-y-3 rounded-lg border border-border bg-canvas p-4"
        >
          <h3 className="text-sm font-medium text-text">
            Pemeriksaan transaksi
          </h3>
          <p className="text-sm text-text-muted">
            Tandai transaksi bila status gateway dan status lokal tidak
            konsisten. Status pembayaran hanya berubah melalui notifikasi
            gateway dan tidak dapat diubah manual dari halaman ini.
          </p>

          {payment.needs_review ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="warning">Perlu pemeriksaan</Badge>
                <span className="text-xs text-text-muted">
                  Ditandai {formatDateTime(payment.review_flagged_at)}
                </span>
              </div>
              <p className="whitespace-pre-wrap break-words text-sm text-text">
                {payment.review_reason}
              </p>
              <Button
                variant="secondary"
                size="sm"
                loading={busy}
                onClick={() => void setPaymentReview(payment.id, false)}
              >
                Batalkan tanda pemeriksaan
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label
                  htmlFor={`alasan-pemeriksaan-${payment.id}`}
                  className="mb-1 block text-sm font-medium text-text"
                >
                  Alasan pemeriksaan
                </label>
                <textarea
                  id={`alasan-pemeriksaan-${payment.id}`}
                  rows={3}
                  maxLength={REVIEW_REASON_MAX}
                  value={reviewReason}
                  disabled={busy}
                  onChange={(event) => setReviewReason(event.target.value)}
                  aria-invalid={reviewError ? true : undefined}
                  aria-describedby={
                    reviewError
                      ? `alasan-pemeriksaan-error-${payment.id}`
                      : undefined
                  }
                  className="w-full rounded-md border border-border bg-surface px-3 py-2 text-base text-text outline-none transition-colors focus:border-primary-strong"
                />
                {reviewError && (
                  <p
                    id={`alasan-pemeriksaan-error-${payment.id}`}
                    role="alert"
                    className="mt-1 text-sm text-danger"
                  >
                    {reviewError}
                  </p>
                )}
              </div>
              <Button
                size="sm"
                loading={busy}
                onClick={() => void setPaymentReview(payment.id, true)}
              >
                Tandai untuk pemeriksaan
              </Button>
            </div>
          )}
        </section>
      </div>
    )
  }

  const renderItem = (item: TransactionItem) => {
    const detailId = `detail-${item.kind}-${item.id}`
    const expanded = expandedId === item.id
    let title: string
    let subtitle: string
    let badges: React.ReactNode
    let detail: React.ReactNode

    if (item.kind === 'order') {
      const { order } = item
      const meta = getMeta(ORDER_STATUS, order.status)
      const flaggedCount = order.payments.filter(
        (payment) => payment.needs_review,
      ).length
      title = order.courses?.title ?? 'Kursus tidak tersedia'
      subtitle = `${order.profiles?.full_name ?? 'Tanpa nama'} · ${formatMoney(order.amount, order.currency)} · ${formatDateTime(order.created_at)}`
      badges = (
        <>
          <Badge tone={meta.tone}>{meta.label}</Badge>
          {flaggedCount > 0 && (
            <Badge tone="warning">
              {flaggedCount} pembayaran perlu pemeriksaan
            </Badge>
          )}
        </>
      )
      detail = renderOrderDetail(order)
    } else if (item.kind === 'payment') {
      const { payment } = item
      const meta = getMeta(PAYMENT_STATUS, payment.status)
      title =
        payment.orders?.courses?.title ??
        payment.subscriptions?.plans?.name ??
        'Transaksi'
      subtitle = `${payment.profiles?.full_name ?? 'Tanpa nama'} · ${formatMoney(payment.amount, payment.currency)} · ${payment.provider} Sandbox · ${formatDateTime(payment.created_at)}`
      badges = (
        <>
          <Badge tone={meta.tone}>{meta.label}</Badge>
          {payment.provider_status && (
            <Badge tone="neutral">Gateway: {payment.provider_status}</Badge>
          )}
          {payment.needs_review && (
            <Badge tone="warning">Perlu pemeriksaan</Badge>
          )}
        </>
      )
      detail = renderPaymentDetail(payment)
    } else {
      const { subscription } = item
      const meta = getMeta(SUBSCRIPTION_STATUS, subscription.status)
      const flaggedCount = subscription.payments.filter(
        (payment) => payment.needs_review,
      ).length
      title = subscription.plans?.name ?? 'Paket tidak tersedia'
      subtitle = `${subscription.profiles?.full_name ?? 'Tanpa nama'} · ${formatDateTime(subscription.started_at)} – ${formatDateTime(subscription.expires_at)}`
      badges = (
        <>
          <Badge tone={meta.tone}>{meta.label}</Badge>
          {flaggedCount > 0 && (
            <Badge tone="warning">
              {flaggedCount} pembayaran perlu pemeriksaan
            </Badge>
          )}
        </>
      )
      detail = renderSubscriptionDetail(subscription)
    }

    return (
      <li
        key={`${item.kind}-${item.id}`}
        className="rounded-lg border border-border bg-surface p-4"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1.5">
            <p className="break-words font-medium text-text">{title}</p>
            <p className="break-words text-sm text-text-muted">{subtitle}</p>
            <div className="flex flex-wrap items-center gap-2">{badges}</div>
          </div>
          <Button
            variant="secondary"
            size="sm"
            className="shrink-0 self-start"
            aria-expanded={expanded}
            aria-controls={expanded ? detailId : undefined}
            onClick={() => toggleDetail(item.id)}
          >
            {expanded ? 'Tutup detail' : 'Lihat detail'}
          </Button>
        </div>
        {expanded && (
          <div id={detailId} className="mt-4 border-t border-border pt-4">
            {detail}
          </div>
        )}
      </li>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-text">Transaksi</h1>
          <p className="mt-1 text-sm text-text-muted">
            Periksa order, pembayaran, dan langganan platform.
          </p>
        </div>
        <Link
          to="/bantuan"
          className="text-sm font-medium text-primary-strong underline-offset-4 hover:underline"
        >
          Buka halaman Bantuan
        </Link>
      </div>

      {notice && (
        <p role="status" className="text-sm text-success">
          {notice}
        </p>
      )}
      {actionError && (
        <p role="alert" className="text-sm text-danger">
          {actionError}
        </p>
      )}

      <div
        role="tablist"
        aria-label="Jenis transaksi"
        className="flex gap-1 overflow-x-auto border-b border-border"
      >
        {TABS.map(({ key, label }) => {
          const selected = tab === key
          return (
            <button
              key={key}
              id={`tab-${key}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls="panel-transaksi"
              tabIndex={selected ? 0 : -1}
              onClick={() => selectTab(key)}
              onKeyDown={(event) => {
                if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') {
                  return
                }
                event.preventDefault()
                const index = TABS.findIndex((entry) => entry.key === key)
                const offset = event.key === 'ArrowRight' ? 1 : -1
                const next =
                  TABS[(index + offset + TABS.length) % TABS.length].key
                selectTab(next)
                document.getElementById(`tab-${next}`)?.focus()
              }}
              className={`shrink-0 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
                selected
                  ? 'border-primary-strong text-primary-strong'
                  : 'border-transparent text-text-muted hover:text-text'
              }`}
            >
              {label}
              <span
                className={`ml-2 rounded-full px-2 py-0.5 text-xs ${
                  selected
                    ? 'bg-primary-strong/10 text-primary-strong'
                    : 'bg-surface-muted/40 text-text-muted'
                }`}
              >
                {tabCounts[key]}
              </span>
            </button>
          )
        })}
      </div>

      <div
        id="panel-transaksi"
        role="tabpanel"
        aria-labelledby={`tab-${tab}`}
        className="space-y-4"
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label htmlFor="cari-transaksi" className="block lg:col-span-2">
            <span className="mb-1 block text-sm font-medium text-text">
              Cari transaksi
            </span>
            <input
              id="cari-transaksi"
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value)
                setPage(1)
              }}
              placeholder="ID, siswa, kursus, paket, atau external ID"
              className="h-11 w-full rounded-md border border-border bg-surface px-3 text-base text-text outline-none transition-colors focus:border-primary-strong"
            />
          </label>
          <label htmlFor="filter-status-transaksi" className="block">
            <span className="mb-1 block text-sm font-medium text-text">
              Status
            </span>
            <select
              id="filter-status-transaksi"
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value)
                setPage(1)
              }}
              className="h-11 w-full rounded-md border border-border bg-surface px-3 text-base text-text outline-none transition-colors focus:border-primary-strong"
            >
              <option value="all">Semua status</option>
              {statusOptions.map((status) => (
                <option key={status} value={status}>
                  {getMeta(statusMap, status).label}
                </option>
              ))}
            </select>
          </label>
          <label htmlFor="tanggal-dari-transaksi" className="block">
            <span className="mb-1 block text-sm font-medium text-text">
              Dibuat dari tanggal
            </span>
            <input
              id="tanggal-dari-transaksi"
              type="date"
              value={fromDate}
              onChange={(event) => {
                setFromDate(event.target.value)
                setPage(1)
              }}
              className="h-11 w-full rounded-md border border-border bg-surface px-3 text-base text-text outline-none transition-colors focus:border-primary-strong"
            />
          </label>
          <label htmlFor="tanggal-sampai-transaksi" className="block">
            <span className="mb-1 block text-sm font-medium text-text">
              Sampai tanggal
            </span>
            <input
              id="tanggal-sampai-transaksi"
              type="date"
              value={toDate}
              onChange={(event) => {
                setToDate(event.target.value)
                setPage(1)
              }}
              className="h-11 w-full rounded-md border border-border bg-surface px-3 text-base text-text outline-none transition-colors focus:border-primary-strong"
            />
          </label>
        </div>

        {dateError && (
          <p role="alert" className="text-sm text-danger">
            {dateError}
          </p>
        )}

        {(search || statusFilter !== 'all' || fromDate || toDate) && (
          <Button variant="ghost" size="sm" onClick={resetFilters}>
            Reset filter
          </Button>
        )}

        {currentItems.length === 0 ? (
          <EmptyState
            title="Belum ada transaksi"
            description="Order, pembayaran, dan langganan akan tampil di sini."
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="Tidak ada transaksi yang cocok"
            description="Coba ubah kata kunci, status, atau rentang tanggal."
          />
        ) : (
          <ul className="space-y-2">{visible.map(renderItem)}</ul>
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
    </div>
  )
}
