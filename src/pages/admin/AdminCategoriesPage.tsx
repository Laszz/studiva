import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Spinner } from '../../components/ui/Spinner'

type CategoryRow = {
  id: string
  name: string
  slug: string
  is_active: boolean
  created_at: string
  courseCount: number
}

type FieldErrors = { name?: string; slug?: string }

function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export default function AdminCategoriesPage() {
  const [rows, setRows] = useState<CategoryRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [active, setActive] = useState(true)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

  useEffect(() => {
    let mounted = true

    const load = async () => {
      setLoading(true)
      setError('')
      const [categoryResult, courseResult] = await Promise.all([
        supabase
          .from('categories')
          .select('id, name, slug, is_active, created_at')
          .order('name'),
        supabase.from('courses').select('category_id'),
      ])

      if (!mounted) return
      if (categoryResult.error || courseResult.error) {
        setError('Kategori gagal dimuat. Coba lagi.')
        setLoading(false)
        return
      }

      const counts = new Map<string, number>()
      for (const course of courseResult.data ?? []) {
        if (course.category_id) {
          counts.set(course.category_id, (counts.get(course.category_id) ?? 0) + 1)
        }
      }

      setRows(
        (categoryResult.data ?? []).map((row) => ({
          ...row,
          courseCount: counts.get(row.id) ?? 0,
        })) as CategoryRow[],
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

  const openEdit = (row: CategoryRow) => {
    setNotice('')
    setActionError('')
    setConfirmDeleteId(null)
    setEditingId(row.id)
    setName(row.name)
    setActive(row.is_active)
    setErrors({})
    setFormOpen(true)
  }

  const save = async () => {
    setActionError('')
    setNotice('')
    const trimmedName = name.trim()
    const trimmedSlug = slugify(trimmedName)
    const nextErrors: FieldErrors = {}
    if (!trimmedName) {
      nextErrors.name = 'Nama kategori wajib diisi.'
    } else if (!trimmedSlug) {
      nextErrors.slug = 'Nama kategori harus mengandung huruf atau angka.'
    } else if (
      rows.some((row) => row.slug === trimmedSlug && row.id !== editingId)
    ) {
      nextErrors.slug = 'Nama kategori sudah digunakan.'
    }
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setSaving(true)
    if (editingId) {
      const { data, error: saveError } = await supabase
        .from('categories')
        .update({ name: trimmedName, slug: trimmedSlug, is_active: active })
        .eq('id', editingId)
        .select('id, name, slug, is_active, created_at')
        .single()
      setSaving(false)
      if (saveError) {
        setActionError(
          saveError.code === '23505'
            ? 'Nama kategori sudah digunakan.'
            : 'Kategori gagal disimpan. Coba lagi.',
        )
        return
      }
      setRows((items) =>
        items
          .map((item) =>
            item.id === editingId
              ? { ...item, ...data, courseCount: item.courseCount }
              : item,
          )
          .sort((a, b) => a.name.localeCompare(b.name)),
      )
      setNotice('Kategori diperbarui.')
      resetForm()
      return
    }

    const { data, error: saveError } = await supabase
      .from('categories')
      .insert({ name: trimmedName, slug: trimmedSlug, is_active: active })
      .select('id, name, slug, is_active, created_at')
      .single()
    setSaving(false)
    if (saveError) {
      setActionError(
        saveError.code === '23505'
          ? 'Slug sudah digunakan kategori lain.'
          : 'Kategori gagal disimpan. Coba lagi.',
      )
      return
    }
    setRows((items) =>
      [...items, { ...data, courseCount: 0 } as CategoryRow].sort((a, b) =>
        a.name.localeCompare(b.name),
      ),
    )
    setNotice('Kategori ditambahkan.')
    resetForm()
  }

  const toggleActive = async (row: CategoryRow) => {
    setNotice('')
    setActionError('')
    setBusyId(row.id)
    const { error: toggleError } = await supabase
      .from('categories')
      .update({ is_active: !row.is_active })
      .eq('id', row.id)
    setBusyId(null)
    if (toggleError) {
      setActionError('Status kategori gagal diubah. Coba lagi.')
      return
    }
    setRows((items) =>
      items.map((item) =>
        item.id === row.id ? { ...item, is_active: !row.is_active } : item,
      ),
    )
    setNotice(
      row.is_active ? 'Kategori dinonaktifkan.' : 'Kategori diaktifkan kembali.',
    )
  }

  const remove = async (row: CategoryRow) => {
    setNotice('')
    setActionError('')
    setBusyId(row.id)
    const { error: deleteError } = await supabase
      .from('categories')
      .delete()
      .eq('id', row.id)
    setBusyId(null)
    if (deleteError) {
      setActionError(
        deleteError.code === '23503'
          ? 'Kategori masih dipakai kursus. Nonaktifkan saja.'
          : 'Kategori gagal dihapus. Coba lagi.',
      )
      return
    }
    setRows((items) => items.filter((item) => item.id !== row.id))
    setConfirmDeleteId(null)
    setNotice('Kategori dihapus.')
  }

  if (loading) {
    return <Spinner label="Memuat kategori…" />
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-text">Kategori Kursus</h1>
          <p className="mt-1 text-sm text-text-muted">
            Kelola kategori yang dipakai Guru saat membuat kursus.
          </p>
        </div>
        {!formOpen && (
          <Button onClick={openCreate}>Tambah kategori</Button>
        )}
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
        <section className="space-y-4 rounded-lg border border-border bg-surface p-4">
          <h2 className="text-base font-semibold text-text">
            {editingId ? 'Edit kategori' : 'Tambah kategori'}
          </h2>
          <div className="grid gap-4">
            <label htmlFor="nama-kategori" className="block">
              <span className="mb-1 block text-sm font-medium text-text">Nama</span>
              <input
                id="nama-kategori"
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                aria-invalid={errors.name ? true : undefined}
                aria-describedby={errors.name ? 'nama-kategori-error' : undefined}
                className="h-11 w-full rounded-md border border-border bg-surface px-3 text-base text-text outline-none transition-colors focus:border-primary-strong"
              />
              {errors.name && (
                <span
                  id="nama-kategori-error"
                  role="alert"
                  className="mt-1 block text-sm text-danger"
                >
                  {errors.name}
                </span>
              )}
              {errors.slug && (
                <span
                  id="slug-kategori-error"
                  role="alert"
                  className="mt-1 block text-sm text-danger"
                >
                  {errors.slug}
                </span>
              )}
            </label>
          </div>
          <label htmlFor="aktif-kategori" className="flex items-center gap-2 text-sm text-text">
            <input
              id="aktif-kategori"
              type="checkbox"
              checked={active}
              onChange={(event) => setActive(event.target.checked)}
              className="size-4 rounded border-border"
            />
            Kategori aktif (muncul sebagai pilihan kursus baru)
          </label>
          <div className="flex gap-2">
            <Button loading={saving} onClick={() => void save()}>
              {saving ? 'Menyimpan…' : 'Simpan'}
            </Button>
            <Button variant="ghost" disabled={saving} onClick={resetForm}>
              Batal
            </Button>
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
          title="Belum ada kategori"
          description="Tambahkan kategori agar Guru dapat mengelompokkan kursus."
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
                  <Badge tone={row.courseCount > 0 ? 'info' : 'neutral'}>
                    {row.courseCount} kursus
                  </Badge>
                </div>
                {row.courseCount > 0 && (
                  <p className="mt-1 text-sm text-text-muted">
                    Dipakai kursus, tidak dapat dihapus.
                  </p>
                )}
              </div>

              {confirmDeleteId === row.id ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm text-text">Hapus kategori ini?</span>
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
                  {row.courseCount === 0 && (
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
