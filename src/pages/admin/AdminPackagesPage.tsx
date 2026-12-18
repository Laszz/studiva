import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { formatRupiah } from '../../lib/format'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Spinner } from '../../components/ui/Spinner'

type PlanRow = {
  id: string
  name: string
  description: string | null
  price: number
  duration_days: number
  is_active: boolean
  created_at: string
  updated_at: string
  subscriptionCount: number
}

type FieldErrors = { name?: string; price?: string; duration?: string }

export default function AdminPackagesPage() {
  const [rows, setRows] = useState<PlanRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [price, setPrice] = useState('')
  const [duration, setDuration] = useState('')
  const [active, setActive] = useState(true)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

  useEffect(() => {
    let mounted = true

    const load = async () => {
      setLoading(true)
      setError('')
      const [planResult, subscriptionResult] = await Promise.all([
        supabase
          .from('plans')
          .select(
            'id, name, description, price, duration_days, is_active, created_at, updated_at',
          )
          .order('price'),
        supabase.from('subscriptions').select('plan_id'),
      ])

      if (!mounted) return
      if (planResult.error || subscriptionResult.error) {
        setError('Paket gagal dimuat. Coba lagi.')
        setLoading(false)
        return
      }

      const counts = new Map<string, number>()
      for (const subscription of subscriptionResult.data ?? []) {
        if (subscription.plan_id) {
          counts.set(
            subscription.plan_id,
            (counts.get(subscription.plan_id) ?? 0) + 1,
          )
        }
      }

      setRows(
        (planResult.data ?? []).map((row) => ({
          ...row,
          subscriptionCount: counts.get(row.id) ?? 0,
        })) as PlanRow[],
      )
      setLoading(false)
    }

    void load()
    return () => {
      mounted = false
    }
  }, [])

  const resetForm = () => {
    setFormOpen(false)
    setEditingId(null)
    setName('')
    setDescription('')
    setPrice('')
    setDuration('')
    setActive(true)
    setErrors({})
  }

  const openCreate = () => {
    resetForm()
    setNotice('')
    setActionError('')
    setConfirmDeleteId(null)
    setFormOpen(true)
  }

  const openEdit = (row: PlanRow) => {
    setNotice('')
    setActionError('')
    setConfirmDeleteId(null)
    setEditingId(row.id)
    setName(row.name)
    setDescription(row.description ?? '')
    setPrice(String(row.price))
    setDuration(String(row.duration_days))
    setActive(row.is_active)
    setErrors({})
    setFormOpen(true)
  }

  const save = async () => {
    setActionError('')
    setNotice('')
    const trimmedName = name.trim()
    const trimmedPrice = price.trim()
    const trimmedDuration = duration.trim()
    const nextErrors: FieldErrors = {}
    if (!trimmedName) nextErrors.name = 'Nama paket wajib diisi.'
    if (!/^\d+$/.test(trimmedPrice)) {
      nextErrors.price = 'Harga harus berupa angka bulat 0 atau lebih.'
    }
    if (!/^\d+$/.test(trimmedDuration) || Number(trimmedDuration) <= 0) {
      nextErrors.duration = 'Durasi harus berupa angka bulat lebih dari 0 hari.'
    }
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    const payload = {
      name: trimmedName,
      description: description.trim() || null,
      price: Number(trimmedPrice),
      duration_days: Number(trimmedDuration),
      is_active: active,
      updated_at: new Date().toISOString(),
    }

    setSaving(true)
    if (editingId) {
      const { data, error: saveError } = await supabase
        .from('plans')
        .update(payload)
        .eq('id', editingId)
        .select(
          'id, name, description, price, duration_days, is_active, created_at, updated_at',
        )
        .single()
      setSaving(false)
      if (saveError) {
        setActionError(
          saveError.code === '23514'
            ? 'Harga atau durasi paket tidak valid.'
            : 'Paket gagal disimpan. Coba lagi.',
        )
        return
      }
      setRows((items) =>
        items.map((item) =>
          item.id === editingId
            ? { ...item, ...data, subscriptionCount: item.subscriptionCount }
            : item,
        ),
      )
      setNotice('Paket diperbarui.')
      resetForm()
      return
    }

    const { data, error: saveError } = await supabase
      .from('plans')
      .insert(payload)
      .select(
        'id, name, description, price, duration_days, is_active, created_at, updated_at',
      )
      .single()
    setSaving(false)
    if (saveError) {
      setActionError(
        saveError.code === '23514'
          ? 'Harga atau durasi paket tidak valid.'
          : 'Paket gagal disimpan. Coba lagi.',
      )
      return
    }
    setRows((items) =>
      [...items, { ...data, subscriptionCount: 0 } as PlanRow].sort(
        (a, b) => a.price - b.price,
      ),
    )
    setNotice('Paket ditambahkan.')
    resetForm()
  }

  const toggleActive = async (row: PlanRow) => {
    setNotice('')
    setActionError('')
    setBusyId(row.id)
    const { error: toggleError } = await supabase
      .from('plans')
      .update({
        is_active: !row.is_active,
        updated_at: new Date().toISOString(),
      })
      .eq('id', row.id)
    setBusyId(null)
    if (toggleError) {
      setActionError('Status paket gagal diubah. Coba lagi.')
      return
    }
    setRows((items) =>
      items.map((item) =>
        item.id === row.id ? { ...item, is_active: !row.is_active } : item,
      ),
    )
    setNotice(
      row.is_active ? 'Paket dinonaktifkan.' : 'Paket diaktifkan kembali.',
    )
  }

  const remove = async (row: PlanRow) => {
    setNotice('')
    setActionError('')
    setBusyId(row.id)
    const { error: deleteError } = await supabase
      .from('plans')
      .delete()
      .eq('id', row.id)
    setBusyId(null)
    if (deleteError) {
      setActionError(
        deleteError.code === '23503'
          ? 'Paket masih dipakai langganan. Nonaktifkan saja.'
          : 'Paket gagal dihapus. Coba lagi.',
      )
      return
    }
    setRows((items) => items.filter((item) => item.id !== row.id))
    setConfirmDeleteId(null)
    setNotice('Paket dihapus.')
  }

  const previewPrice = /^\d+$/.test(price.trim())
  const previewDuration = /^\d+$/.test(duration.trim())

  if (loading) {
    return <Spinner label="Memuat paket langganan…" />
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-text">Paket Langganan</h1>
          <p className="mt-1 text-sm text-text-muted">
            Kelola paket langganan yang ditawarkan kepada Siswa.
          </p>
        </div>
        {!formOpen && <Button onClick={openCreate}>Tambah paket</Button>}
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

      {formOpen && (
        <section className="grid gap-6 rounded-lg border border-border bg-surface p-4 lg:grid-cols-[1fr_18rem]">
          <div className="space-y-4">
            <h2 className="text-base font-semibold text-text">
              {editingId ? 'Edit paket' : 'Tambah paket'}
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <label htmlFor="nama-paket" className="block sm:col-span-2">
                <span className="mb-1 block text-sm font-medium text-text">
                  Nama
                </span>
                <input
                  id="nama-paket"
                  type="text"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  aria-invalid={errors.name ? true : undefined}
                  aria-describedby={errors.name ? 'nama-paket-error' : undefined}
                  className="h-11 w-full rounded-md border border-border bg-surface px-3 text-base text-text outline-none transition-colors focus:border-primary-strong"
                />
                {errors.name && (
                  <span
                    id="nama-paket-error"
                    role="alert"
                    className="mt-1 block text-sm text-danger"
                  >
                    {errors.name}
                  </span>
                )}
              </label>
              <label htmlFor="deskripsi-paket" className="block sm:col-span-2">
                <span className="mb-1 block text-sm font-medium text-text">
                  Deskripsi
                </span>
                <textarea
                  id="deskripsi-paket"
                  rows={3}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  className="w-full rounded-md border border-border bg-surface px-3 py-2 text-base text-text outline-none transition-colors focus:border-primary-strong"
                />
              </label>
              <label htmlFor="harga-paket" className="block">
                <span className="mb-1 block text-sm font-medium text-text">
                  Harga (Rp)
                </span>
                <input
                  id="harga-paket"
                  type="text"
                  inputMode="numeric"
                  value={price}
                  onChange={(event) => setPrice(event.target.value)}
                  aria-invalid={errors.price ? true : undefined}
                  aria-describedby={errors.price ? 'harga-paket-error' : undefined}
                  className="h-11 w-full rounded-md border border-border bg-surface px-3 text-base text-text outline-none transition-colors focus:border-primary-strong"
                />
                {errors.price && (
                  <span
                    id="harga-paket-error"
                    role="alert"
                    className="mt-1 block text-sm text-danger"
                  >
                    {errors.price}
                  </span>
                )}
              </label>
              <label htmlFor="durasi-paket" className="block">
                <span className="mb-1 block text-sm font-medium text-text">
                  Durasi (hari)
                </span>
                <input
                  id="durasi-paket"
                  type="text"
                  inputMode="numeric"
                  value={duration}
                  onChange={(event) => setDuration(event.target.value)}
                  aria-invalid={errors.duration ? true : undefined}
                  aria-describedby={
                    errors.duration ? 'durasi-paket-error' : undefined
                  }
                  className="h-11 w-full rounded-md border border-border bg-surface px-3 text-base text-text outline-none transition-colors focus:border-primary-strong"
                />
                {errors.duration && (
                  <span
                    id="durasi-paket-error"
                    role="alert"
                    className="mt-1 block text-sm text-danger"
                  >
                    {errors.duration}
                  </span>
                )}
              </label>
            </div>
            <label
              htmlFor="aktif-paket"
              className="flex items-center gap-2 text-sm text-text"
            >
              <input
                id="aktif-paket"
                type="checkbox"
                checked={active}
                onChange={(event) => setActive(event.target.checked)}
                className="size-4 rounded border-border"
              />
              Paket aktif (tersedia untuk pembelian baru)
            </label>
            <div className="flex gap-2">
              <Button loading={saving} onClick={() => void save()}>
                {saving ? 'Menyimpan…' : 'Simpan'}
              </Button>
              <Button variant="ghost" disabled={saving} onClick={resetForm}>
                Batal
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-sm font-medium text-text">Pratinjau Siswa</p>
            <div className="rounded-lg border border-border bg-surface p-4">
              <p className="font-semibold text-text">{name.trim() || 'Nama paket'}</p>
              <p className="mt-1 text-sm text-text-muted">
                {description.trim() || 'Deskripsi paket'}
              </p>
              <p className="mt-3 text-xl font-semibold text-primary-strong">
                {previewPrice ? formatRupiah(Number(price.trim())) : '—'}
                <span className="ml-1 text-sm font-normal text-text-muted">
                  / {previewDuration ? `${Number(duration.trim())} hari` : '…'}
                </span>
              </p>
              {!active && (
                <p className="mt-2 text-xs text-text-muted">
                  Paket nonaktif tidak tampil untuk pembelian baru.
                </p>
              )}
            </div>
          </div>
        </section>
      )}

      {error ? (
        <div className="space-y-4">
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
          <Button variant="secondary" onClick={() => window.location.reload()}>
            Muat ulang
          </Button>
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          title="Belum ada paket langganan"
          description="Tambahkan paket agar Siswa dapat berlangganan."
        />
      ) : (
        <ul className="space-y-2">
          {rows.map((row) => (
            <li
              key={row.id}
              className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium text-text">{row.name}</p>
                  <Badge tone={row.is_active ? 'success' : 'neutral'}>
                    {row.is_active ? 'Aktif' : 'Nonaktif'}
                  </Badge>
                  <Badge tone={row.subscriptionCount > 0 ? 'info' : 'neutral'}>
                    {row.subscriptionCount} langganan
                  </Badge>
                </div>
                <p className="mt-1 text-sm text-text-muted">
                  {formatRupiah(row.price)} / {row.duration_days} hari
                  {row.description ? ` · ${row.description}` : ''}
                </p>
                {row.subscriptionCount > 0 && (
                  <p className="mt-1 text-sm text-text-muted">
                    Dipakai langganan, tidak dapat dihapus.
                  </p>
                )}
              </div>

              {confirmDeleteId === row.id ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm text-text">Hapus paket ini?</span>
                  <Button
                    variant="danger"
                    size="sm"
                    disabled={busyId === row.id}
                    onClick={() => void remove(row)}
                  >
                    {busyId === row.id ? 'Menghapus…' : 'Ya, hapus'}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busyId === row.id}
                    onClick={() => setConfirmDeleteId(null)}
                  >
                    Batal
                  </Button>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busyId === row.id}
                    onClick={() => openEdit(row)}
                  >
                    Edit
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busyId === row.id}
                    onClick={() => void toggleActive(row)}
                  >
                    {row.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                  </Button>
                  {row.subscriptionCount === 0 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busyId === row.id}
                      onClick={() => {
                        setNotice('')
                        setActionError('')
                        setConfirmDeleteId(row.id)
                      }}
                    >
                      Hapus
                    </Button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
