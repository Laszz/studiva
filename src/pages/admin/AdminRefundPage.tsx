import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { formatDate } from '../../lib/format'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Spinner } from '../../components/ui/Spinner'

type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info'
type RefundStatus = 'refund_pending' | 'refunded'

type PaymentRow = {
  id: string
  order_id: string | null
  subscription_id: string | null
  provider: string
  external_id: string | null
  amount: number
  currency: string
  status: string
  provider_status: string | null
  raw_notification_reference: string | null
  paid_at: string | null
  created_at: string
  orders: { status: string; courses: { title: string } | null } | null
  subscriptions: {
    status: string
    plans: { name: string } | null
  } | null
  profiles: { full_name: string | null } | null
}

type RefundRow = {
  id: string
  payment_id: string
  user_id: string
  order_id: string | null
  subscription_id: string | null
  amount: number
  currency: string
  status: RefundStatus
  reason: string
  refund_date: string
  process_reference: string
  completed_at: string | null
  created_at: string
  updated_at: string
}

type RefundMeta = { label: string; tone: Tone }

const REASON_MAX = 500
const REFERENCE_MAX = 160

const REFUND_STATUS: Record<RefundStatus, RefundMeta> = {
  refund_pending: { label: 'Refund menunggu', tone: 'warning' },
  refunded: { label: 'Refund selesai', tone: 'info' },
}

function refundMeta(status: RefundStatus): RefundMeta {
  return REFUND_STATUS[status] ?? { label: status || '—', tone: 'neutral' }
}

function formatMoney(amount: number, currency: string): string {
  return `${new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: currency || 'IDR',
    maximumFractionDigits: 0,
  }).format(amount)} (${currency || 'IDR'})`
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

function formatDateOnly(value: string): string {
  if (!value) return '—'
  const [year, month, day] = value.split('-').map(Number)
  if (!year || !month || !day) return value
  return formatDate(new Date(year, month - 1, day))
}

function todayLocalDate(): string {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function actionErrorMessage(error: unknown, fallback: string): string {
  const message = (error as { message?: unknown } | null)?.message
  if (typeof message !== 'string' || !message.trim()) return fallback
  if (
    /failed to fetch|networkerror|network (error|request failed)|load failed/i.test(
      message,
    )
  ) {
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

function paymentTitle(payment: PaymentRow | undefined): string {
  if (!payment) return 'Pembayaran tidak ditemukan'
  return (
    payment.orders?.courses?.title ??
    payment.subscriptions?.plans?.name ??
    'Transaksi'
  )
}

function paymentType(payment: PaymentRow | undefined): string {
  if (!payment) return '—'
  return payment.order_id ? 'Kursus' : 'Langganan'
}

export default function AdminRefundPage() {
  const [payments, setPayments] = useState<PaymentRow[]>([])
  const [refunds, setRefunds] = useState<RefundRow[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  const [activePaymentId, setActivePaymentId] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const [amount, setAmount] = useState('')
  const [refundStatus, setRefundStatus] =
    useState<RefundStatus>('refund_pending')
  const [refundDate, setRefundDate] = useState(todayLocalDate)
  const [reference, setReference] = useState('')
  const [formError, setFormError] = useState('')
  const [busyPaymentId, setBusyPaymentId] = useState<string | null>(null)
  const [busyRefundId, setBusyRefundId] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')

  useEffect(() => {
    let active = true

    const load = async () => {
      setLoading(true)
      setLoadError('')
      try {
        const [paymentsResult, refundsResult] = await Promise.all([
          supabase
            .from('payments')
            .select(
              'id, order_id, subscription_id, provider, external_id, amount, currency, status, provider_status, raw_notification_reference, paid_at, created_at, orders(status, courses(title)), subscriptions(status, plans(name)), profiles!payments_user_id_fkey(full_name)',
            )
            .order('created_at', { ascending: false }),
          supabase
            .from('refunds')
            .select(
              'id, payment_id, user_id, order_id, subscription_id, amount, currency, status, reason, refund_date, process_reference, completed_at, created_at, updated_at',
            )
            .order('created_at', { ascending: false }),
        ])

        if (!active) return
        if (paymentsResult.error || refundsResult.error) {
          setLoadError('Refund gagal dimuat. Coba lagi.')
          return
        }
        setPayments((paymentsResult.data ?? []) as unknown as PaymentRow[])
        setRefunds((refundsResult.data ?? []) as unknown as RefundRow[])
      } catch {
        if (active) setLoadError('Refund gagal dimuat. Coba lagi.')
      } finally {
        if (active) setLoading(false)
      }
    }

    void load()
    return () => {
      active = false
    }
  }, [reloadKey])

  const refundByPaymentId = useMemo(() => {
    const map = new Map<string, RefundRow>()
    for (const refund of refunds) map.set(refund.payment_id, refund)
    return map
  }, [refunds])

  const paymentById = useMemo(() => {
    const map = new Map<string, PaymentRow>()
    for (const payment of payments) map.set(payment.id, payment)
    return map
  }, [payments])

  const eligiblePayments = useMemo(
    () =>
      payments.filter(
        (payment) =>
          payment.status === 'paid' && !refundByPaymentId.has(payment.id),
      ),
    [payments, refundByPaymentId],
  )

  const toggleForm = (payment: PaymentRow) => {
    setNotice('')
    setActionError('')
    setFormError('')
    if (activePaymentId === payment.id) {
      setActivePaymentId(null)
      return
    }
    setActivePaymentId(payment.id)
    setReason('')
    setAmount(String(payment.amount))
    setRefundStatus('refund_pending')
    setRefundDate(todayLocalDate())
    setReference('')
  }

  const submitRefund = async (
    event: React.FormEvent<HTMLFormElement>,
    payment: PaymentRow,
  ) => {
    event.preventDefault()
    setNotice('')
    setActionError('')
    setFormError('')

    const trimmedReason = reason.trim()
    const trimmedReference = reference.trim()
    if (!trimmedReason) {
      setFormError('Alasan refund wajib diisi.')
      return
    }
    if (trimmedReason.length > REASON_MAX) {
      setFormError(`Alasan refund maksimal ${REASON_MAX} karakter.`)
      return
    }
    if (!/^\d+$/.test(amount.trim())) {
      setFormError('Nominal refund harus berupa angka bulat lebih dari 0.')
      return
    }
    const numericAmount = Number(amount.trim())
    if (!Number.isSafeInteger(numericAmount) || numericAmount <= 0) {
      setFormError('Nominal refund harus berupa angka bulat lebih dari 0.')
      return
    }
    if (numericAmount > payment.amount) {
      setFormError(
        `Nominal refund tidak boleh melebihi batas pembayaran (${formatMoney(payment.amount, payment.currency)}).`,
      )
      return
    }
    if (!refundDate) {
      setFormError('Tanggal refund wajib diisi.')
      return
    }
    if (!trimmedReference) {
      setFormError('Referensi proses wajib diisi.')
      return
    }
    if (trimmedReference.length > REFERENCE_MAX) {
      setFormError(`Referensi proses maksimal ${REFERENCE_MAX} karakter.`)
      return
    }

    setBusyPaymentId(payment.id)
    try {
      const { error } = await supabase.rpc('admin_record_refund', {
        p_payment_id: payment.id,
        p_amount: numericAmount,
        p_reason: trimmedReason,
        p_status: refundStatus,
        p_refund_date: refundDate,
        p_reference: trimmedReference,
      })
      if (error) {
        setFormError(
          actionErrorMessage(error, 'Refund gagal disimpan. Coba lagi.'),
        )
        return
      }
      setNotice(
        refundStatus === 'refunded'
          ? 'Refund berhasil dicatat dan akses terkait dicabut.'
          : 'Refund menunggu berhasil dicatat.',
      )
      setActivePaymentId(null)
      setReloadKey((value) => value + 1)
    } catch (error) {
      setFormError(
        actionErrorMessage(error, 'Refund gagal disimpan. Coba lagi.'),
      )
    } finally {
      setBusyPaymentId(null)
    }
  }

  const completeRefund = async (refundId: string) => {
    setNotice('')
    setActionError('')
    setBusyRefundId(refundId)
    try {
      const { error } = await supabase.rpc('admin_complete_refund', {
        p_refund_id: refundId,
      })
      if (error) {
        setActionError(
          actionErrorMessage(error, 'Refund gagal diselesaikan. Coba lagi.'),
        )
        return
      }
      setNotice('Refund berhasil diselesaikan dan akses terkait dicabut.')
      setReloadKey((value) => value + 1)
    } catch (error) {
      setActionError(
        actionErrorMessage(error, 'Refund gagal diselesaikan. Coba lagi.'),
      )
    } finally {
      setBusyRefundId(null)
    }
  }

  if (loading) {
    return <Spinner label="Memuat refund…" />
  }

  const header = (
    <div>
      <h1 className="text-2xl font-semibold text-text">Refund</h1>
      <p className="mt-1 text-sm text-text-muted">
        Catat refund manual dan pantau statusnya. Proses pengembalian dana
        dilakukan melalui gateway di luar halaman ini.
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

  return (
    <div className="space-y-8">
      {header}

      <p className="text-sm text-text-muted">
        Catatan gateway bersifat baca dan tidak diubah oleh pencatatan refund.
        Hanya Admin yang dapat mencatat atau menyelesaikan refund.
      </p>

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

      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-semibold text-text">
            Pembayaran dapat direfund
          </h2>
          <Badge tone="neutral">{eligiblePayments.length}</Badge>
        </div>
        <p className="text-sm text-text-muted">
          Hanya pembayaran berstatus lunas yang belum memiliki refund yang
          dapat dicatat.
        </p>

        {eligiblePayments.length === 0 ? (
          <p className="text-sm text-text-muted">
            Tidak ada pembayaran lunas yang dapat direfund.
          </p>
        ) : (
          <ul className="space-y-2">
            {eligiblePayments.map((payment) => {
              const open = activePaymentId === payment.id
              const busy = busyPaymentId === payment.id
              const formId = `refund-form-${payment.id}`
              return (
                <li
                  key={payment.id}
                  className="rounded-lg border border-border bg-surface p-4"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 space-y-1.5">
                      <p className="break-words font-medium text-text">
                        {paymentTitle(payment)}
                      </p>
                      <p className="break-words text-sm text-text-muted">
                        {payment.profiles?.full_name ?? 'Tanpa nama'} ·{' '}
                        {formatMoney(payment.amount, payment.currency)} ·{' '}
                        Dibayar {formatDateTime(payment.paid_at)}
                      </p>
                      <p className="break-all font-mono text-xs text-text-muted">
                        {payment.external_id ?? 'Tanpa external ID'} ·{' '}
                        {payment.id}
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone="success">Lunas</Badge>
                        <Badge tone="neutral">
                          {paymentType(payment)}
                        </Badge>
                        <Badge tone="neutral">
                          {payment.provider} Sandbox
                        </Badge>
                      </div>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      className="shrink-0 self-start"
                      aria-expanded={open}
                      aria-controls={open ? formId : undefined}
                      disabled={busy}
                      onClick={() => toggleForm(payment)}
                    >
                      {open ? 'Tutup formulir' : 'Catat refund'}
                    </Button>
                  </div>

                  {open && (
                    <form
                      id={formId}
                      className="mt-4 space-y-4 border-t border-border pt-4"
                      onSubmit={(event) => void submitRefund(event, payment)}
                    >
                      <p className="text-sm text-text">
                        Batas nominal refund:{' '}
                        <strong className="font-semibold">
                          {formatMoney(payment.amount, payment.currency)}
                        </strong>
                      </p>

                      {formError && (
                        <p role="alert" className="text-sm text-danger">
                          {formError}
                        </p>
                      )}

                      <div className="grid gap-4 sm:grid-cols-2">
                        <label
                          htmlFor={`alasan-refund-${payment.id}`}
                          className="block sm:col-span-2"
                        >
                          <span className="mb-1 block text-sm font-medium text-text">
                            Alasan refund
                          </span>
                          <textarea
                            id={`alasan-refund-${payment.id}`}
                            rows={3}
                            maxLength={REASON_MAX}
                            required
                            value={reason}
                            disabled={busy}
                            onChange={(event) => setReason(event.target.value)}
                            className="w-full rounded-md border border-border bg-surface px-3 py-2 text-base text-text outline-none transition-colors focus:border-primary-strong"
                          />
                        </label>

                        <label
                          htmlFor={`nominal-refund-${payment.id}`}
                          className="block"
                        >
                          <span className="mb-1 block text-sm font-medium text-text">
                            Nominal refund ({payment.currency})
                          </span>
                          <input
                            id={`nominal-refund-${payment.id}`}
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={payment.amount}
                            step={1}
                            required
                            value={amount}
                            disabled={busy}
                            onChange={(event) => setAmount(event.target.value)}
                            className="h-11 w-full rounded-md border border-border bg-surface px-3 text-base text-text outline-none transition-colors focus:border-primary-strong"
                          />
                        </label>

                        <label
                          htmlFor={`status-refund-${payment.id}`}
                          className="block"
                        >
                          <span className="mb-1 block text-sm font-medium text-text">
                            Status refund
                          </span>
                          <select
                            id={`status-refund-${payment.id}`}
                            value={refundStatus}
                            disabled={busy}
                            onChange={(event) =>
                              setRefundStatus(
                                event.target.value as RefundStatus,
                              )
                            }
                            className="h-11 w-full rounded-md border border-border bg-surface px-3 text-base text-text outline-none transition-colors focus:border-primary-strong"
                          >
                            <option value="refund_pending">
                              Refund menunggu proses
                            </option>
                            <option value="refunded">
                              Refund selesai
                            </option>
                          </select>
                        </label>

                        <label
                          htmlFor={`tanggal-refund-${payment.id}`}
                          className="block"
                        >
                          <span className="mb-1 block text-sm font-medium text-text">
                            Tanggal refund
                          </span>
                          <input
                            id={`tanggal-refund-${payment.id}`}
                            type="date"
                            required
                            value={refundDate}
                            disabled={busy}
                            onChange={(event) =>
                              setRefundDate(event.target.value)
                            }
                            className="h-11 w-full rounded-md border border-border bg-surface px-3 text-base text-text outline-none transition-colors focus:border-primary-strong"
                          />
                        </label>

                        <label
                          htmlFor={`referensi-refund-${payment.id}`}
                          className="block"
                        >
                          <span className="mb-1 block text-sm font-medium text-text">
                            Referensi proses
                          </span>
                          <input
                            id={`referensi-refund-${payment.id}`}
                            type="text"
                            maxLength={REFERENCE_MAX}
                            required
                            value={reference}
                            disabled={busy}
                            placeholder="Nomor tiket atau bukti proses gateway"
                            onChange={(event) =>
                              setReference(event.target.value)
                            }
                            className="h-11 w-full rounded-md border border-border bg-surface px-3 text-base text-text outline-none transition-colors focus:border-primary-strong"
                          />
                        </label>
                      </div>

                      <p className="text-xs text-text-muted">
                        {refundStatus === 'refunded'
                          ? 'Refund selesai akan menandai order/langganan sebagai refunded dan mencabut akses terkait.'
                          : 'Refund menunggu akan menandai order/langganan sebagai refund_pending tanpa mencabut akses.'}
                      </p>

                      <div className="flex flex-wrap gap-2">
                        <Button type="submit" size="sm" loading={busy}>
                          Simpan refund
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={busy}
                          onClick={() => setActivePaymentId(null)}
                        >
                          Batal
                        </Button>
                      </div>
                    </form>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-semibold text-text">
            Riwayat refund
          </h2>
          <Badge tone="neutral">{refunds.length}</Badge>
        </div>

        {refunds.length === 0 ? (
          <EmptyState
            title="Belum ada refund"
            description="Refund manual yang dicatat akan tampil di sini."
          />
        ) : (
          <ul className="space-y-2">
            {refunds.map((refund) => {
              const payment = paymentById.get(refund.payment_id)
              const meta = refundMeta(refund.status)
              const busy = busyRefundId === refund.id
              return (
                <li
                  key={refund.id}
                  className="rounded-lg border border-border bg-surface p-4"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 space-y-1.5">
                      <p className="break-words font-medium text-text">
                        {paymentTitle(payment)}
                      </p>
                      <p className="break-words text-sm text-text-muted">
                        {payment?.profiles?.full_name ?? 'Tanpa nama'} ·{' '}
                        {formatMoney(refund.amount, refund.currency)}
                        {payment
                          ? ` dari ${formatMoney(payment.amount, payment.currency)}`
                          : ''}{' '}
                        · {formatDateOnly(refund.refund_date)}
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                        <Badge tone="neutral">
                          {paymentType(payment)}
                        </Badge>
                      </div>
                    </div>
                    {refund.status === 'refund_pending' && (
                      <Button
                        size="sm"
                        className="shrink-0 self-start"
                        loading={busy}
                        onClick={() => void completeRefund(refund.id)}
                      >
                        Tandai refund selesai
                      </Button>
                    )}
                  </div>

                  <dl className="mt-4 grid gap-4 border-t border-border pt-4 sm:grid-cols-2 lg:grid-cols-3">
                    <DetailField label="Alasan">
                      <span className="whitespace-pre-wrap">
                        {refund.reason}
                      </span>
                    </DetailField>
                    <DetailField label="Referensi proses">
                      <span className="break-all font-mono text-xs">
                        {refund.process_reference}
                      </span>
                    </DetailField>
                    <DetailField label="Tanggal refund">
                      {formatDateOnly(refund.refund_date)}
                    </DetailField>
                    <DetailField label="Dicatat">
                      {formatDateTime(refund.created_at)}
                    </DetailField>
                    <DetailField label="Diselesaikan">
                      {formatDateTime(refund.completed_at)}
                    </DetailField>
                    <DetailField label="ID Refund">
                      <span className="break-all font-mono text-xs">
                        {refund.id}
                      </span>
                    </DetailField>
                    <DetailField label="Status gateway">
                      {payment?.provider_status ?? '—'}
                    </DetailField>
                    <DetailField label="Referensi notifikasi gateway">
                      <span className="break-all font-mono text-xs">
                        {payment?.raw_notification_reference ?? '—'}
                      </span>
                    </DetailField>
                    <DetailField label="External ID">
                      <span className="break-all font-mono text-xs">
                        {payment?.external_id ?? '—'}
                      </span>
                    </DetailField>
                  </dl>

                  <p className="mt-3 text-xs text-text-muted">
                    {refund.status === 'refunded'
                      ? 'Refund selesai. Status order/langganan mengikuti refunded dan akses terkait sudah dicabut.'
                      : 'Refund masih menunggu. Status order/langganan mengikuti refund_pending; akses dicabut setelah refund selesai.'}
                  </p>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
