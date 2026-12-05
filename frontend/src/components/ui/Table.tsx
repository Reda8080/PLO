import clsx from 'clsx';
import type { ReactNode } from 'react';

export interface Column<T> {
  key: string;
  header: ReactNode;
  render: (row: T, index: number) => ReactNode;
  align?: 'left' | 'right' | 'center';
  className?: string;
  headerClassName?: string;
}

export function Table<T>({
  columns,
  rows,
  rowKey,
  onRowClick,
  caption,
  dense,
  className,
  maxHeight,
  rowClassName,
  testId,
}: {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T, i: number) => string | number;
  onRowClick?: (row: T) => void;
  caption?: string;
  dense?: boolean;
  className?: string;
  maxHeight?: number;
  rowClassName?: (row: T) => string | undefined;
  testId?: string;
}) {
  const pad = dense ? 'px-3 py-1.5' : 'px-3 py-2.5';
  return (
    <div className={clsx('overflow-auto', className)} style={maxHeight ? { maxHeight } : undefined}>
      <table className="min-w-full text-sm" data-testid={testId}>
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead className="sticky top-0 z-10 bg-slate-50">
          <tr>
            {columns.map((c) => (
              <th
                key={c.key}
                scope="col"
                className={clsx(
                  pad,
                  'whitespace-nowrap border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500',
                  c.align === 'right' ? 'text-right' : c.align === 'center' ? 'text-center' : 'text-left',
                  c.headerClassName,
                )}
              >
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((r, i) => (
            <tr
              key={rowKey(r, i)}
              onClick={onRowClick ? () => onRowClick(r) : undefined}
              className={clsx(onRowClick && 'cursor-pointer hover:bg-brand-50/50', rowClassName?.(r))}
            >
              {columns.map((c) => (
                <td
                  key={c.key}
                  className={clsx(
                    pad,
                    'text-slate-700',
                    c.align === 'right' ? 'text-right tabular-nums' : c.align === 'center' ? 'text-center' : 'text-left',
                    c.className,
                  )}
                >
                  {c.render(r, i)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
