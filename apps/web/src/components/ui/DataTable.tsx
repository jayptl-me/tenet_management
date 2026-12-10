'use client';

import { clsx } from 'clsx';
import { Search, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { motion } from 'motion/react';
import { staggerContainer } from '@/lib/animations';
import { Input } from './Input';
import { Button } from './Button';
import { Select } from './Select';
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
  onRowClick?: (row: T) => void;
  /** Optional accessible label for clickable rows and mobile cards. */
  getRowLabel?: (row: T) => string;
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
const INTERACTIVE_DESCENDANT_SELECTOR = 'button, a, input, select, textarea, [role="button"]';

export function isFromNestedInteractive(event: {
  target: EventTarget | null;
  currentTarget: EventTarget | null;
}): boolean {
  const target = event.target as HTMLElement | null;
  if (!target || target === event.currentTarget) return false;
  const interactive = target.closest(INTERACTIVE_DESCENDANT_SELECTOR);
  return Boolean(interactive && interactive !== event.currentTarget);
}

// ── Skeleton Row ───────────────────────────────────────

function SkeletonRow({ columns }: { columns: number }) {
  return (
    <tr>
      {Array.from({ length: columns }).map((_, j) => (
        <td key={j} className="border-b border-b-[color:var(--border-color)] px-4 py-3">
          <ShimmerBlock className="h-4 w-3/4" />
        </td>
      ))}
    </tr>
  );
}

// ── Mobile Card Skeleton ───────────────────────────────

function MobileCardSkeleton() {
  return (
    <div className="rounded-[var(--radius-lg)] border border-[color:var(--border-color)] bg-[color:var(--color-card-bg)] p-4 shadow-[var(--shadow-xs)]">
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
  onRowClick,
  getRowLabel,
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

  const handleRowKeyDown = (event: React.KeyboardEvent<HTMLElement>, row: T) => {
    if (!onRowClick || event.defaultPrevented || isFromNestedInteractive(event)) return;
    if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
      if (event.key === ' ' || event.key === 'Spacebar') {
        event.preventDefault();
      }
      onRowClick(row);
    }
  };

  const tableContent = (
    <>
      {/* Toolbar / search */}
      {(searchable || toolbar) && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {searchable && onSearchChange && (
            <div className="relative max-w-sm sm:w-72">
              <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[color:var(--color-text-muted)]" />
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
          className="flex flex-wrap items-center gap-3 rounded-[var(--radius-lg)] border border-[color:var(--color-brand-200)] bg-[color:var(--color-brand-50)] px-4 py-2.5"
          role="region"
          aria-label="Bulk actions"
        >
          <span className="text-[13px] font-bold text-[color:var(--color-brand-800)] tabular-nums">
            {selection.size} selected
          </span>
          <div className="flex flex-wrap items-center gap-2">{bulkActions}</div>
          <button
            type="button"
            onClick={clearSelection}
            className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-[color:var(--color-brand-700)] hover:underline"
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
            <div className="rounded-[var(--radius-xl)] border border-[color:var(--border-color)] bg-[color:var(--color-card-bg)] px-6 py-12 text-center shadow-[var(--shadow-sm)]">
              {emptyState ?? (
                <div className="flex flex-col items-center gap-2">
                  <p className="text-[15px] font-semibold text-[color:var(--color-text-muted)]">
                    No data found
                  </p>
                  <p className="text-[13px] text-[color:var(--color-text-muted)]">
                    Try adjusting your search or filters
                  </p>
                </div>
              )}
            </div>
          ) : (
            data.map((row) => (
              <div
                key={keyExtractor(row)}
                role={onRowClick ? 'button' : undefined}
                tabIndex={onRowClick ? 0 : undefined}
                aria-label={onRowClick && getRowLabel ? getRowLabel(row) : undefined}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                onKeyDown={onRowClick ? (e) => handleRowKeyDown(e, row) : undefined}
                className={clsx(
                  'rounded-lg border border-[color:var(--border-color)] bg-[color:var(--color-card-bg)] p-4 shadow-[var(--shadow-xs)] transition-all duration-[var(--transition-duration)]',
                  onRowClick &&
                    'cursor-pointer hover:border-[color:var(--color-brand-200)] hover:shadow-[var(--shadow-sm)] focus-visible:ring-2 focus-visible:ring-[color:var(--focus-ring-color)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--focus-ring-offset-bg)] focus-visible:outline-none active:scale-[var(--active-press-scale)]',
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
          'overflow-x-auto rounded-[var(--radius-xl)] border border-[color:var(--border-color)] bg-[color:var(--color-card-bg)] shadow-[var(--shadow-card)]',
          mobileCardRenderer && 'hidden md:block',
        )}
      >
        <table className="w-full border-collapse bg-[color:var(--color-card-bg)]">
          <thead className="sticky top-0 z-10">
            <tr className="bg-[color:var(--color-field-bg)]">
              {selectable && (
                <th className="w-10 border-b border-b-[color:var(--border-color)] px-4 py-3">
                  <input
                    type="checkbox"
                    checked={allPageSelected}
                    ref={(el) => {
                      if (el) el.indeterminate = somePageSelected;
                    }}
                    onChange={togglePage}
                    className="h-4 w-4 cursor-pointer accent-[color:var(--color-brand-500)]"
                    aria-label="Select all rows on this page"
                  />
                </th>
              )}
              {columns.map((col, i) => (
                <th
                  key={i}
                  className={clsx(
                    'border-b border-b-[color:var(--border-color)] px-4 py-3 text-left text-[11px] font-bold tracking-wider text-[color:var(--color-text-muted)] uppercase',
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
                  {emptyState ?? (
                    <div className="flex flex-col items-center gap-2">
                      <p className="text-[15px] font-semibold text-[color:var(--color-text-muted)]">
                        No data found
                      </p>
                      <p className="text-[13px] text-[color:var(--color-text-muted)]">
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
                    tabIndex={onRowClick ? 0 : undefined}
                    aria-label={onRowClick && getRowLabel ? getRowLabel(row) : undefined}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    onKeyDown={onRowClick ? (e) => handleRowKeyDown(e, row) : undefined}
                    className={clsx(
                      'border-b border-b-[color:var(--border-color)] transition-colors duration-[var(--transition-duration)] last:border-b-0',
                      isSelected
                        ? 'bg-[color:var(--color-brand-50)]'
                        : 'bg-[color:var(--color-card-bg)] hover:bg-[color:var(--color-field-bg-hover)]',
                      onRowClick &&
                        'cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[color:var(--focus-ring-color)]',
                    )}
                  >
                    {selectable && (
                      <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleRow(rowKey)}
                          className="h-4 w-4 cursor-pointer accent-[color:var(--color-brand-500)]"
                          aria-label={`Select row ${rowKey}`}
                        />
                      </td>
                    )}
                    {columns.map((col, colIdx) => (
                      <td
                        key={colIdx}
                        className={clsx(
                          'px-4 py-3 text-[13px] font-medium text-[color:var(--color-text-primary)]',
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
            <span className="text-[13px] font-medium text-[color:var(--color-text-muted)]">
              Rows per page:
            </span>
            <Select
              options={PER_PAGE_OPTIONS.map((n) => ({ value: String(n), label: String(n) }))}
              value={String(pagination.perPage)}
              aria-label="Rows per page"
              onChange={(e) => pagination.onPerPageChange(Number(e.target.value))}
              className="min-h-8 w-[4.5rem] py-1 text-[13px] font-semibold"
            />
          </div>

          <div className="flex items-center gap-3">
            <span className="text-[13px] font-medium text-[color:var(--color-text-muted)]">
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
