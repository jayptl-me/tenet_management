'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import type { DataTablePagination } from '@/components/ui/DataTable';

export interface UseTablePaginationOptions {
  defaultPage?: number;
  defaultPerPage?: number;
  /**
   * Optional list of filter values. Whenever any value in this list changes,
   * the current page resets to 1 automatically.
   */
  resetDeps?: readonly unknown[];
}

export interface UseTablePaginationResult {
  page: number;
  perPage: number;
  setPage: (page: number) => void;
  setPerPage: (perPage: number) => void;
  resetPage: () => void;
  getPaginationProps: (total: number) => DataTablePagination;
}

/**
 * Computes a stable signature for filter dependencies so pagination can reset
 * to page 1 when any filter changes without dynamic dependency arrays.
 */
export function serializeResetDeps(resetDeps?: readonly unknown[]): string {
  if (!resetDeps || resetDeps.length === 0) return '';
  return JSON.stringify(resetDeps);
}

/**
 * Shared pagination state hook for DataTable admin list pages.
 * Manages `page` and `perPage`, resets to page 1 when filter dependencies
 * change or when page size changes, and builds a ready-to-pass
 * `DataTablePagination` object.
 */
export function useTablePagination(
  options: UseTablePaginationOptions = {},
): UseTablePaginationResult {
  const { defaultPage = 1, defaultPerPage = 25, resetDeps } = options;
  const [page, setPage] = useState(defaultPage);
  const [perPage, setPerPageState] = useState(defaultPerPage);

  const resetSignature = serializeResetDeps(resetDeps);
  const prevSignatureRef = useRef(resetSignature);

  useEffect(() => {
    if (prevSignatureRef.current !== resetSignature) {
      prevSignatureRef.current = resetSignature;
      setPage(1);
    }
  }, [resetSignature]);

  const resetPage = useCallback(() => {
    setPage(1);
  }, []);

  const setPerPage = useCallback((nextPerPage: number) => {
    setPerPageState(nextPerPage);
    setPage(1);
  }, []);

  const getPaginationProps = useCallback(
    (total: number): DataTablePagination => ({
      page,
      perPage,
      total,
      onPageChange: setPage,
      onPerPageChange: setPerPage,
    }),
    [page, perPage, setPerPage],
  );

  return {
    page,
    perPage,
    setPage,
    setPerPage,
    resetPage,
    getPaginationProps,
  };
}
