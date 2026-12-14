'use client';

import { useRef, useState } from 'react';
import type { ExportProfile, ExportResource } from '@pg/types';
import {
  downloadCsvExport,
  formatExportResultMessage,
  isExportAbortError,
  type ExportDownloadOptions,
  type ExportDownloadResult,
} from '@/lib/exportDownload';
import { parseApiError } from '@/lib/errorParser';

export const CSV_EXPORT_CANCELLED_MESSAGE = 'CSV export cancelled.';

export interface UseCsvExportOptions {
  resource: ExportResource;
  profile?: ExportProfile;
  nounPlural?: string;
  fallbackFilename?: string;
  getParams?: () => URLSearchParams | Record<string, string | undefined | null> | undefined;
  parseError?: (error: unknown) => Promise<string> | string;
  onStart?: () => void;
  onSuccess?: (result: ExportDownloadResult, message: string) => void;
  onCancel?: (message: string) => void;
  onError?: (message: string, error: unknown) => void;
}

export interface UseCsvExportResult {
  exporting: boolean;
  handleExportCsv: () => Promise<void>;
  handleCancelExport: () => void;
}

/**
 * Runs one CSV export request lifecycle against an abort ref and loading setter.
 * Exported for focused unit testing without module mocking.
 */
export async function executeCsvExport(
  abortRef: { current: AbortController | null },
  setExporting: (value: boolean) => void,
  options: UseCsvExportOptions,
  downloadFn: (
    downloadOptions: ExportDownloadOptions,
  ) => Promise<ExportDownloadResult> = downloadCsvExport,
): Promise<void> {
  const controller = new AbortController();
  abortRef.current = controller;
  setExporting(true);
  options.onStart?.();
  try {
    const result = await downloadFn({
      resource: options.resource,
      profile: options.profile ?? 'summary',
      params: options.getParams?.(),
      fallbackFilename: options.fallbackFilename,
      signal: controller.signal,
    });
    const message = formatExportResultMessage(result, options.nounPlural);
    options.onSuccess?.(result, message);
  } catch (err) {
    if (isExportAbortError(err)) {
      options.onCancel?.(CSV_EXPORT_CANCELLED_MESSAGE);
    } else {
      const message = options.parseError
        ? await options.parseError(err)
        : (await parseApiError(err)).message;
      options.onError?.(message, err);
    }
  } finally {
    if (abortRef.current === controller) {
      abortRef.current = null;
    }
    setExporting(false);
  }
}

/**
 * Encapsulates CSV export loading state, AbortController tracking, cancellation,
 * result message formatting, and error parsing around `downloadCsvExport`.
 */
export function useCsvExport(options: UseCsvExportOptions): UseCsvExportResult {
  const [exporting, setExporting] = useState(false);
  const exportAbortRef = useRef<AbortController | null>(null);

  const handleCancelExport = () => {
    exportAbortRef.current?.abort();
  };

  const handleExportCsv = async () => {
    await executeCsvExport(exportAbortRef, setExporting, options);
  };

  return {
    exporting,
    handleExportCsv,
    handleCancelExport,
  };
}
