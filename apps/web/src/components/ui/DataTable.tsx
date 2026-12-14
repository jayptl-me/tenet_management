'use client';

import { clsx } from 'clsx';
import { Search, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { motion } from 'motion/react';
import { staggerContainer } from '@/lib/animations';
import { Input } from './Input';
import { Button } from './Button';
import { Select } from './Select';
import { CheckboxBox } from './Checkbox';
import { ShimmerBlock } from '@/components/ui/Skeleton';

// ── Types ──────────────────────────────────────────────

export interface DataTableColumn<T> {
  header: string;
  accessor: keyof T | ((row: T) => React.ReactNode);
  className?: string;
  sortable?: boolean;
}

export interface DataTablePagination {
  page: number;
  perPage: number;
  total: number;
  onPageChange: (page: number) => void;
  onPerPageChange: (perPage: number) => void;
}

export interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  data: T[];
  keyExtractor: (row: T) => string;
  isLoading?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  pagination?: DataTablePagination;
  emptyState?: React.ReactNode;
  readFailed?: boolean;
  onRetry?: () => void;
  onRowClick?: (row: T) => void;
  className?: string;
  animate?: boolean;
  /** When provided, on mobile (<768px) render each row as a card instead of a table */
  mobileCardRenderer?: (row: T) => React.ReactNode;
  /** Row selection + contextual bulk action bar */
  selectable?: boolean;
  selectedKeys?: Set<string>;
  onSelectionChange?: (keys: Set<string>) => void;
  bulkActions?: React.ReactNode;
  /** Slot rendered above the table (filter rows, tab strips, etc.). */
  toolbar?: React.ReactNode;
}

const PER_PAGE_OPTIONS = [10, 25, 50, 100];

// ── Skeleton Row ───────────────────────────────────────

function SkeletonRow({ columns }: { columns: number }) {
  return (
    <tr>
      {Array.from({ length: columns }).map((_, j) => (
        <td key={j} className="border-b border-b-(--border-color) px-4 py-3">
          <ShimmerBlock className="h-4 w-3/4" />
        </td>
      ))}
    </tr>
  );
}

// ── Mobile Card Skeleton ───────────────────────────────

function MobileCardSkeleton() {
  return (
    <div className="rounded-[var(--radius-lg)] border border-(--border-color) bg-(--color-card-bg) p-4 shadow-[var(--shadow-xs)]">
      <ShimmerBlock className="mb-2 h-4 w-3/4" />
      <ShimmerBlock className="h-3 w-1/2" />
    </div>
  );
}

// ── Component ──────────────────────────────────────────

export function DataTable<T>({
  columns,
  data,
  keyExtractor,
  isLoading = false,
  searchable = false,
  searchPlaceholder = 'Search...',
  searchValue = '',
  onSearchChange,
  pagination,
  emptyState,
  readFailed = false,
  onRetry,
  onRowClick,
  className,
  animate = true,
  mobileCardRenderer,
  selectable = false,
  selectedKeys,
  onSelectionChange,
  bulkActions,
  toolbar,
}: DataTableProps<T>) {
  const pages = pagination ? Math.ceil(pagination.total / pagination.perPage) : 0;
  const selection = selectedKeys ?? new Set<string>();
  const pageSelectedCount = data.filter((row) => selection.has(keyExtractor(row))).length;
  const allPageSelected = data.length > 0 && pageSelectedCount === data.length;
  const somePageSelected = pageSelectedCount > 0 && !allPageSelected;

  const toggleRow = (key: string) => {
    if (!onSelectionChange) return;
    const next = new Set(selection);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    onSelectionChange(next);
  };

  const togglePage = () => {
    if (!onSelectionChange) return;
    const next = new Set(selection);
    if (allPageSelected) {
      for (const row of data) next.delete(keyExtractor(row));
    } else {
      for (const row of data) next.add(keyExtractor(row));
    }
    onSelectionChange(next);
  };

  const clearSelection = () => onSelectionChange?.(new Set<string>());

  if (!isLoading && readFailed) {
    return (
      <div
        className="rounded-[var(--radius-xl)] border border-(--border-color) bg-(--color-card-bg) px-6 py-10 text-center shadow-[var(--shadow-sm)]"
        role="alert"
      >
        <p className="text-15 font-semibold text-(--color-text-primary)">
          The list could not be read
        </p>
        <p className="text-13 mt-1 text-(--color-text-muted)">
          No rows are shown because the read did not complete.
        </p>
        {onRetry && (
          <Button className="mt-4" onClick={onRetry}>
            Try again
          </Button>
        )}
      </div>
    );
  }

  // A null empty state means the caller has already explained the failure
  // above the list. Drawing a framed header and an empty 200px body underneath
  // would present a failed read as an empty ledger.
  if (!isLoading && data.length === 0 && emptyState === null) return null;

  const tableContent = (
    <>
      {/* Toolbar / search */}
      {(searchable || toolbar) && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {searchable && onSearchChange && (
            <div className="relative max-w-sm sm:w-72">
              <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-(--color-text-muted)" />
              <Input
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                value={searchValue}
                onChange={(e) => onSearchChange(e.target.value)}
                className="pl-9"
              />
            </div>
          )}
          {toolbar && <div className="flex flex-1 flex-wrap items-center gap-3">{toolbar}</div>}
        </div>
      )}

      {/* Bulk action bar */}
      {selectable && selection.size > 0 && (
        <div
          className="flex flex-wrap items-center gap-3 rounded-[var(--radius-lg)] border border-(--color-brand-200) bg-(--color-brand-50) px-4 py-2.5"
          role="region"
          aria-label="Bulk actions"
        >
          <span className="text-13 font-bold text-(--color-brand-800) tabular-nums">
            {selection.size} selected
          </span>
          <div className="flex flex-wrap items-center gap-2">{bulkActions}</div>
          <button
            type="button"
            onClick={clearSelection}
            className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-(--color-brand-700) hover:underline"
          >
            <X className="h-3.5 w-3.5" />
            Clear selection
          </button>
        </div>
      )}

      {/* Mobile Card View (only when mobileCardRenderer is provided) */}
      {mobileCardRenderer && (
        <div className="block space-y-3 md:hidden">
          {isLoading ? (
            Array.from({ length: 3 }).map((_, i) => <MobileCardSkeleton key={`mobile-skel-${i}`} />)
          ) : data.length === 0 ? (
            <div className="rounded-[var(--radius-xl)] border border-(--border-color) bg-(--color-card-bg) px-6 py-12 text-center shadow-[var(--shadow-sm)]">
              {emptyState ?? (
                <div className="flex flex-col items-center gap-2">
                  <p className="text-15 font-semibold text-(--color-text-muted)">No data found</p>
                  <p className="text-13 text-(--color-text-muted)">
                    Try adjusting your search or filters
                  </p>
                </div>
              )}
            </div>
          ) : (
            data.map((row) => (
              <div
                key={keyExtractor(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={clsx(
                  'rounded-lg border border-(--border-color) bg-(--color-card-bg) p-4 shadow-[var(--shadow-xs)] transition-all duration-[var(--transition-duration)]',
                  onRowClick &&
                    'cursor-pointer hover:border-(--color-brand-200) hover:shadow-[var(--shadow-sm)] active:scale-[var(--active-press-scale)]',
                )}
              >
                {mobileCardRenderer(row)}
              </div>
            ))
          )}
        </div>
      )}

      {/* Desktop Table (hidden on mobile when card view is active) */}
      <div
        className={clsx(
          'scroll-pt-(--table-header-height) overflow-x-auto rounded-[var(--radius-xl)] border border-(--border-color) bg-(--color-card-bg) shadow-[var(--shadow-card)]',
          mobileCardRenderer && 'hidden md:block',
        )}
      >
        <table className="w-full min-w-180 border-collapse bg-(--color-card-bg)">
          <thead className="sticky top-0 z-10">
            <tr className="bg-(--color-field-bg)">
              {selectable && (
                <th scope="col" className="w-10 border-b border-b-(--border-color) px-4 py-3">
                  <label className="inline-flex cursor-pointer">
                    <CheckboxBox
                      checked={allPageSelected}
                      indeterminate={somePageSelected}
                      onChange={togglePage}
                      aria-label="Select all rows on this page"
                    />
                  </label>
                </th>
              )}
              {columns.map((col, i) => (
                <th
                  key={i}
                  scope="col"
                  className={clsx(
                    'text-11 border-b border-b-(--border-color) px-4 py-3 text-left font-bold tracking-wider text-(--color-text-muted) uppercase',
                    col.className,
                  )}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <SkeletonRow key={`skel-${i}`} columns={columns.length + (selectable ? 1 : 0)} />
              ))
            ) : data.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length + (selectable ? 1 : 0)}
                  className="px-4 py-16 text-center"
                >
                  {emptyState !== undefined ? (
                    emptyState
                  ) : (
                    <div className="flex flex-col items-center gap-2">
                      <p className="text-15 font-semibold text-(--color-text-muted)">
                        No data found
                      </p>
                      <p className="text-13 text-(--color-text-muted)">
                        Try adjusting your search or filters
                      </p>
                    </div>
                  )}
                </td>
              </tr>
            ) : (
              data.map((row) => {
                const rowKey = keyExtractor(row);
                const isSelected = selection.has(rowKey);
                return (
                  <tr
                    key={rowKey}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    className={clsx(
                      'scroll-mt-(--table-scroll-offset-top) border-b border-b-(--border-color) transition-colors duration-[var(--transition-duration)] last:border-b-0',
                      isSelected
                        ? 'bg-(--color-brand-50)'
                        : 'bg-(--color-card-bg) hover:bg-(--color-field-bg-hover)',
                      onRowClick && 'cursor-pointer',
                    )}
                  >
                    {selectable && (
                      <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                        <label className="inline-flex cursor-pointer">
                          <CheckboxBox
                            checked={isSelected}
                            onChange={() => toggleRow(rowKey)}
                            aria-label={`Select row ${rowKey}`}
                          />
                        </label>
                      </td>
                    )}
                    {columns.map((col, colIdx) => (
                      <td
                        key={colIdx}
                        className={clsx(
                          'text-13 px-4 py-3 font-medium text-(--color-text-primary)',
                          col.className,
                        )}
                      >
                        {typeof col.accessor === 'function'
                          ? col.accessor(row)
                          : String(row[col.accessor] ?? '')}
                      </td>
                    ))}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {pagination && pages > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="text-13 font-medium text-(--color-text-muted)">Rows per page:</span>
            <Select
              options={PER_PAGE_OPTIONS.map((n) => ({ value: String(n), label: String(n) }))}
              value={String(pagination.perPage)}
              aria-label="Rows per page"
              onChange={(e) => pagination.onPerPageChange(Number(e.target.value))}
              className="text-13 min-h-8 w-18 py-1 font-semibold"
            />
          </div>

          <div className="flex items-center gap-3">
            <span className="text-13 font-medium text-(--color-text-muted)">
              Page {pagination.page} of {pages} ({pagination.total} total)
            </span>
            <div className="flex gap-1">
              <Button
                variant="outline"
                size="icon"
                disabled={pagination.page <= 1}
                onClick={() => pagination.onPageChange(pagination.page - 1)}
                aria-label="Previous page"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                disabled={pagination.page >= pages}
                onClick={() => pagination.onPageChange(pagination.page + 1)}
                aria-label="Next page"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );

  if (!animate) {
    return <div className={clsx('flex flex-col gap-4', className)}>{tableContent}</div>;
  }

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="visible"
      className={clsx('flex flex-col gap-4', className)}
    >
      {tableContent}
    </motion.div>
  );
}
