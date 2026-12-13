import type { ReactNode } from 'react'

type Column<T> = {
  key: string
  header: ReactNode
  render: (row: T) => ReactNode
}

type Props<T> = {
  columns: Column<T>[]
  rows: T[]
  getRowKey: (row: T, index: number) => string | number
  empty?: string
}

export function Table<T>({
  columns,
  rows,
  getRowKey,
  empty = 'Belum ada data.',
}: Props<T>) {
  if (rows.length === 0) {
    return (
      <p className="py-6 text-center text-sm text-text-muted">{empty}</p>
    )
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full border-collapse text-left text-sm">
        <thead className="bg-surface-muted/30 text-text-muted">
          <tr>
            {columns.map((c) => (
              <th key={c.key} className="px-4 py-3 font-medium">
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={getRowKey(row, i)} className="border-t border-border">
              {columns.map((c) => (
                <td key={c.key} className="px-4 py-3">
                  {c.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
