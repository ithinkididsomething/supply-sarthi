import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState, ErrorState } from '@/components/feedback/StateViews';
import { SkeletonTable } from '@/components/ui/Skeleton';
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
  emptyAction?: ReactNode;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  filterSlot?: ReactNode;
  hasActiveFilters?: boolean;
  onClearFilters?: () => void;
  sort?: DataTableSort | null;
  onSortChange?: (next: DataTableSort) => void;
  page?: number;
  pageSize?: number;
  totalCount?: number;
  onPageChange?: (page: number) => void;
  rowActions?: (row: T) => ReactNode;
  onRowClick?: (row: T) => void;
  rowClassName?: (row: T) => string | undefined;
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
  emptyAction,
  searchValue,
  onSearchChange,
  searchPlaceholder,
  filterSlot,
  hasActiveFilters,
  onClearFilters,
  sort,
  onSortChange,
  page = 1,
  pageSize = 20,
  totalCount,
  onPageChange,
  rowActions,
  onRowClick,
  rowClassName,
}: DataTableProps<T>) {
  const { t } = useTranslation();
  const [compact, setCompact] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem('ss_table_compact') === '1';
  });
  const [hiddenCols, setHiddenCols] = useState<Record<string, boolean>>({});
  const [colsMenuOpen, setColsMenuOpen] = useState(false);
  const [isPhoneViewport, setIsPhoneViewport] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 767px)').matches
      : false,
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = () => setIsPhoneViewport(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const visibleColumns = columns.filter((c) => !hiddenCols[c.key]);
  const total = totalCount ?? rows.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const handleSort = (key: string) => {
    if (!onSortChange) return;
    if (sort?.key === key) {
      onSortChange({ key, direction: sort.direction === 'asc' ? 'desc' : 'asc' });
    } else {
      onSortChange({ key, direction: 'asc' });
    }
  };

  const toggleDensity = () => {
    setCompact((prev) => {
      const next = !prev;
      window.localStorage.setItem('ss_table_compact', next ? '1' : '0');
      return next;
    });
  };

  const cellPad = compact ? 'px-3 py-1.5' : 'px-4 py-3';

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2">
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
          ) : null}
          {filterSlot ? <div className="flex flex-wrap items-center gap-2">{filterSlot}</div> : null}
          {hasActiveFilters && onClearFilters ? (
            <button
              type="button"
              onClick={onClearFilters}
              className="inline-flex h-9 items-center gap-1 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-xs font-medium text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('actions.clearAll')}</span>
            </button>
          ) : null}
        </div>

        {!isLoading && rows.length > 0 ? (
          <div className="relative hidden items-center gap-1.5 md:flex">
            <button
              type="button"
              onClick={toggleDensity}
              aria-label={t('actions.density')}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-xs font-medium text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)] cursor-pointer"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{compact ? t('actions.compact') : t('actions.comfortable')}</span>
            </button>

            {columns.length > 2 ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setColsMenuOpen((v) => !v)}
                  aria-expanded={colsMenuOpen}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-xs font-medium text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)] cursor-pointer"
                >
                  <Columns3 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('actions.columns')}</span>
                </button>
                {colsMenuOpen ? (
                  <div className="absolute right-0 z-[var(--z-modal)] mt-1 w-48 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-2 shadow-[var(--shadow-md)]">
                    {columns.map((col) => (
                      <label
                        key={col.key}
                        className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-xs text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
                      >
                        <input
                          type="checkbox"
                          checked={!hiddenCols[col.key]}
                          onChange={() =>
                            setHiddenCols((prev) => ({ ...prev, [col.key]: !prev[col.key] }))
                          }
                        />
                        <span className="truncate">{col.header}</span>
                      </label>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {isLoading ? (
        <SkeletonTable rows={5} />
      ) : errorMessage ? (
        <ErrorState message={errorMessage} onRetry={onRetry} />
      ) : rows.length === 0 ? (
        <EmptyState
          title={
            searchValue?.trim()
              ? t('table.noResultsFor', { query: searchValue.trim() })
              : hasActiveFilters
                ? t('states.emptyTitle')
                : emptyTitle
          }
          description={searchValue?.trim() || hasActiveFilters ? undefined : emptyDescription}
          action={searchValue?.trim() || hasActiveFilters ? undefined : emptyAction}
        />
      ) : isPhoneViewport ? (
        <div className="space-y-2.5">
          {rows.map((row) => (
            <div
              key={getRowId(row)}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={cn(
                'rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5 shadow-[var(--shadow-sm)]',
                onRowClick && 'cursor-pointer hover:border-[var(--color-border-strong)]',
                rowClassName?.(row),
              )}
            >
              <div className="space-y-1.5">
                {visibleColumns.slice(0, 4).map((col, idx) => (
                  <div
                    key={col.key}
                    className={cn(
                      'flex items-center justify-between gap-3 text-sm',
                      idx === 0 ? 'font-semibold text-[var(--color-text)]' : 'text-[var(--color-text-muted)]',
                    )}
                  >
                    {idx > 0 ? (
                      <span className="shrink-0 text-xs font-medium text-[var(--color-text-subtle)]">
                        {col.header}
                      </span>
                    ) : null}
                    <div className={cn(idx > 0 ? 'text-right' : 'w-full')}>{col.render(row)}</div>
                  </div>
                ))}
              </div>
              {rowActions ? (
                <div className="mt-3 flex justify-end border-t border-[var(--color-border)] pt-2.5">
                  {rowActions(row)}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      ) : (
        <div className="max-h-[70vh] overflow-auto rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-sm)]">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="sticky top-0 z-[var(--z-sticky)] border-b border-[var(--color-border)] bg-[var(--color-surface-muted)] text-xs font-semibold tracking-wider text-[var(--color-text-muted)] uppercase">
              <tr>
                {visibleColumns.map((col) => (
                  <th key={col.key} scope="col" className={cn(cellPad, col.className)}>
                    {col.sortable && onSortChange ? (
                      <button
                        type="button"
                        onClick={() => handleSort(col.key)}
                        className="inline-flex items-center gap-1 hover:text-[var(--color-text)] cursor-pointer"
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
                  <th scope="col" className={cn(cellPad, 'text-right')}>
                    {t('table.actions')}
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]">
              {rows.map((row) => (
                <tr
                  key={getRowId(row)}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={cn(
                    'hover:bg-[var(--color-surface-muted)]/60',
                    onRowClick && 'cursor-pointer',
                    rowClassName?.(row),
                  )}
                >
                  {visibleColumns.map((col) => (
                    <td key={col.key} className={cn(cellPad, 'text-[var(--color-text)]', col.className)}>
                      {col.render(row)}
                    </td>
                  ))}
                  {rowActions ? (
                    <td className={cn(cellPad, 'text-right')}>{rowActions(row)}</td>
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
              className="inline-flex items-center rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-1.5 hover:bg-[var(--color-surface-muted)] disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => onPageChange(page + 1)}
              aria-label={t('table.nextPage')}
              className="inline-flex items-center rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-1.5 hover:bg-[var(--color-surface-muted)] disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
