import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState, ErrorState, LoadingState } from '@/components/feedback/StateViews';
import { cn } from '@/lib/utils/cn';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  sortable?: boolean;
  className?: string;
  render: (row: T) => ReactNode;
}

export interface DataTableSort {
  key: string;
  direction: 'asc' | 'desc';
}

export interface DataTableProps<T> {
  rows: readonly T[];
  columns: readonly DataTableColumn<T>[];
  getRowId: (row: T) => string;
  isLoading?: boolean;
  errorMessage?: string;
  onRetry?: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  filterSlot?: ReactNode;
  sort?: DataTableSort | null;
  onSortChange?: (next: DataTableSort) => void;
  page?: number;
  pageSize?: number;
  totalCount?: number;
  onPageChange?: (page: number) => void;
  rowActions?: (row: T) => ReactNode;
}

export function DataTable<T>({
  rows,
  columns,
  getRowId,
  isLoading = false,
  errorMessage,
  onRetry,
  emptyTitle,
  emptyDescription,
  searchValue,
  onSearchChange,
  searchPlaceholder,
  filterSlot,
  sort,
  onSortChange,
  page = 1,
  pageSize = 20,
  totalCount,
  onPageChange,
  rowActions,
}: DataTableProps<T>) {
  const { t } = useTranslation();

  const total = totalCount ?? rows.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const handleSort = (key: string) => {
    if (!onSortChange) {
      return;
    }
    if (sort?.key === key) {
      onSortChange({ key, direction: sort.direction === 'asc' ? 'desc' : 'asc' });
    } else {
      onSortChange({ key, direction: 'asc' });
    }
  };

  return (
    <div className="space-y-3">
      {onSearchChange || filterSlot ? (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          {onSearchChange ? (
            <div className="relative w-full sm:max-w-xs">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-[var(--color-text-subtle)]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchValue ?? ''}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={searchPlaceholder ?? t('table.searchPlaceholder')}
                aria-label={searchPlaceholder ?? t('table.searchPlaceholder')}
                className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] pr-3 pl-8 text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-subtle)] focus:border-[var(--color-primary)] focus:outline-none"
              />
            </div>
          ) : (
            <div />
          )}
          {filterSlot ? <div className="flex items-center gap-2">{filterSlot}</div> : null}
        </div>
      ) : null}

      {isLoading ? (
        <LoadingState />
      ) : errorMessage ? (
        <ErrorState message={errorMessage} onRetry={onRetry} />
      ) : rows.length === 0 ? (
        <EmptyState title={emptyTitle} description={emptyDescription} />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] shadow-xs">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="border-b border-[var(--color-border)] bg-[var(--color-surface-muted)] text-xs font-semibold tracking-wider text-[var(--color-text-muted)] uppercase">
              <tr>
                {columns.map((col) => (
                  <th key={col.key} scope="col" className={cn('px-4 py-2.5', col.className)}>
                    {col.sortable && onSortChange ? (
                      <button
                        type="button"
                        onClick={() => handleSort(col.key)}
                        className="inline-flex items-center gap-1 hover:text-[var(--color-text)]"
                      >
                        <span>{col.header}</span>
                        {sort?.key === col.key ? (
                          sort.direction === 'asc' ? (
                            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                          )
                        ) : (
                          <ArrowUpDown className="h-3.5 w-3.5 opacity-50" aria-hidden="true" />
                        )}
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                ))}
                {rowActions ? (
                  <th scope="col" className="px-4 py-2.5 text-right">
                    {t('table.actions')}
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]">
              {rows.map((row) => (
                <tr key={getRowId(row)} className="hover:bg-[var(--color-surface-muted)]/60">
                  {columns.map((col) => (
                    <td key={col.key} className={cn('px-4 py-2.5 text-[var(--color-text)]', col.className)}>
                      {col.render(row)}
                    </td>
                  ))}
                  {rowActions ? (
                    <td className="px-4 py-2.5 text-right">{rowActions(row)}</td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {onPageChange && total > 0 ? (
        <div className="flex items-center justify-between text-xs text-[var(--color-text-muted)]">
          <span>
            {t('table.pageSummary', {
              page,
              totalPages,
              total,
            })}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
              aria-label={t('table.previousPage')}
              className="inline-flex items-center rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-1.5 hover:bg-[var(--color-surface-muted)] disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => onPageChange(page + 1)}
              aria-label={t('table.nextPage')}
              className="inline-flex items-center rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-1.5 hover:bg-[var(--color-surface-muted)] disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
