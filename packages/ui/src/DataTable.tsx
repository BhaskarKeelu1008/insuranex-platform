import type { ReactNode } from 'react';

export type Column<T> = {
  key: string;
  header: string;
  align?: 'left' | 'right' | 'center';
  render: (row: T) => ReactNode;
  width?: string;
};

export function DataTable<T extends { id?: string }>({
  columns,
  rows,
  loading,
  empty,
  rowKey,
}: {
  columns: Array<Column<T>>;
  rows: T[];
  loading?: boolean;
  empty?: ReactNode;
  rowKey?: (row: T, index: number) => string;
}) {
  if (loading) {
    return (
      <div className="inx-table-wrap" style={{ padding: '1rem' }}>
        <div className="inx-skeleton" style={{ height: 16, marginBottom: 10 }} />
        <div className="inx-skeleton" style={{ height: 16, marginBottom: 10, width: '92%' }} />
        <div className="inx-skeleton" style={{ height: 16, marginBottom: 10, width: '88%' }} />
        <div className="inx-skeleton" style={{ height: 16, width: '95%' }} />
      </div>
    );
  }

  if (!rows.length) {
    return <>{empty}</>;
  }

  return (
    <div className="inx-table-wrap">
      <table className="inx-table">
        <thead>
          <tr>
            {columns.map((col) => (
              <th key={col.key} style={{ textAlign: col.align ?? 'left', width: col.width }}>
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={rowKey?.(row, index) ?? row.id ?? String(index)}>
              {columns.map((col) => (
                <td key={col.key} style={{ textAlign: col.align ?? 'left' }}>
                  {col.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
