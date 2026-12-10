'use client';

import { useState, useCallback, useMemo } from 'react';
import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { parseApiError } from '@/lib/errorParser';

export interface UseDeleteActionOptions<T> {
  /** API path builder for `api.delete(path)`, e.g. `(row) => \`assets/${row._id}\`` */
  endpoint?: (item: T) => string;
  /** Optional custom delete mutation function when deletion is not a standard DELETE */
  deleteFn?: (item: T) => Promise<unknown>;
  /** React Query keys to invalidate after a successful deletion */
  invalidateKeys?: readonly QueryKey[];
  /** Toast message shown on success. Pass `false` to suppress toast. */
  successMessage?: string | ((item: T) => string) | false;
  /** Optional callback after successful deletion and cache invalidation */
  onSuccess?: (item: T) => void | Promise<void>;
  /** Optional callback on failure with the parsed display error message */
  onError?: (message: string, item: T) => void;
}

export interface DeleteConfirmModalProps {
  open: boolean;
  loading: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export interface UseDeleteActionResult<T> {
  deleteTarget: T | null;
  setDeleteTarget: (item: T | null) => void;
  deleting: boolean;
  handleDelete: () => Promise<void>;
  confirmModalProps: DeleteConfirmModalProps;
}

/**
 * Shared delete confirmation hook backed by TanStack `useMutation`.
 * Manages `deleteTarget`, loading state, error parsing + toasts,
 * cache invalidation, and ready-to-spread `ConfirmModal` props.
 */
export function useDeleteAction<T>(
  options: UseDeleteActionOptions<T>,
): UseDeleteActionResult<T> {
  const { endpoint, deleteFn, invalidateKeys, successMessage, onSuccess, onError } = options;
  const queryClient = useQueryClient();
  const [deleteTarget, setDeleteTarget] = useState<T | null>(null);

  const mutation = useMutation<void, Error, T>({
    mutationFn: async (item: T) => {
      if (deleteFn) {
        await deleteFn(item);
        return;
      }
      if (!endpoint) {
        throw new Error('useDeleteAction requires either `endpoint` or `deleteFn`.');
      }
      await api.delete(endpoint(item)).json();
    },
    onSuccess: async (_data, item) => {
      setDeleteTarget(null);
      if (successMessage !== false && successMessage !== undefined) {
        const msg = typeof successMessage === 'function' ? successMessage(item) : successMessage;
        if (msg) toast.success(msg);
      }
      if (invalidateKeys && invalidateKeys.length > 0) {
        await Promise.all(
          invalidateKeys.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
        );
      }
      await onSuccess?.(item);
    },
    onError: async (err, item) => {
      const message = (await parseApiError(err)).message;
      toast.error(message);
      onError?.(message, item);
    },
  });

  const handleDelete = useCallback(async () => {
    if (!deleteTarget) return;
    try {
      await mutation.mutateAsync(deleteTarget);
    } catch {
      // Handled by mutation onError callback
    }
  }, [deleteTarget, mutation]);

  const handleCancel = useCallback(() => {
    setDeleteTarget(null);
  }, []);

  const confirmModalProps = useMemo<DeleteConfirmModalProps>(
    () => ({
      open: Boolean(deleteTarget),
      loading: mutation.isPending,
      onConfirm: () => {
        void handleDelete();
      },
      onCancel: handleCancel,
    }),
    [deleteTarget, mutation.isPending, handleDelete, handleCancel],
  );

  return {
    deleteTarget,
    setDeleteTarget,
    deleting: mutation.isPending,
    handleDelete,
    confirmModalProps,
  };
}
