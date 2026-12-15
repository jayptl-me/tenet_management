import type { ExportProfile, ExportResource } from '@pg/types';
import { api } from '@/lib/api';

export const DEFAULT_EXPORT_LIMIT = 50_000;

export interface ExportDownloadOptions {
  resource: ExportResource;
  profile?: ExportProfile;
  params?: URLSearchParams | Record<string, string | undefined | null>;
  fallbackFilename?: string;
  signal?: AbortSignal;
}

export interface ExportDownloadResult {
  rowCount: number;
  truncated: boolean;
  limit: number;
  filename: string;
  downloaded: boolean;
}

/**
 * Extracts the filename from a Content-Disposition header, falling back to a
 * deterministic local filename when the header is missing or malformed.
 */
export function parseContentDispositionFilename(
  header: string | null | undefined,
  fallback: string,
): string {
  if (!header) return fallback;
  const utf8Match = /filename\*=UTF-8''([^;\s]+)/i.exec(header);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1]);
    } catch {
      return utf8Match[1];
    }
  }
  const quotedMatch = /filename="([^"]+)"/i.exec(header);
  if (quotedMatch?.[1]) return quotedMatch[1];
  const plainMatch = /filename=([^;\s]+)/i.exec(header);
  if (plainMatch?.[1]) return plainMatch[1];
  return fallback;
}

/**
 * Returns true when an error came from an intentional AbortController cancel.
 */
export function isExportAbortError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = (err as { name?: unknown }).name;
  return name === 'AbortError';
}

/**
 * Builds the relative API path (`exports/:resource?...`) while stripping
 * interactive pagination parameters (`page`, `limit`).
 */
export function buildExportPath(
  resource: ExportResource,
  profile: ExportProfile,
  params?: URLSearchParams | Record<string, string | undefined | null>,
): string {
  const search = new URLSearchParams();
  search.set('profile', profile);

  if (params instanceof URLSearchParams) {
    for (const [key, value] of params.entries()) {
      if (key === 'page' || key === 'limit' || key === 'profile') continue;
      if (value !== '') search.set(key, value);
    }
  } else if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (key === 'page' || key === 'limit' || key === 'profile') continue;
      if (value !== undefined && value !== null && value !== '') {
        search.set(key, value);
      }
    }
  }

  return `exports/${resource}?${search.toString()}`;
}

/**
 * Formats declarative office-voice feedback for an export result.
 */
export function formatExportResultMessage(
  result: ExportDownloadResult,
  nounPlural = 'records',
): string {
  if (result.rowCount === 0) {
    return `Nothing to export: no ${nounPlural} match these filters.`;
  }
  const countText = result.rowCount.toLocaleString();
  if (result.truncated) {
    const limitText = result.limit.toLocaleString();
    return `Exported ${countText} ${nounPlural} (capped at the ${limitText}-row limit). Narrow the filters to export the remaining rows.`;
  }
  return `Exported ${countText} ${nounPlural} for these filters.`;
}

/**
 * Counts the number of data rows (excluding the header row) in an RFC-4180 CSV
 * payload. Handles optional UTF-8 BOM, CRLF/LF/CR endings, escaped quotes
 * (`""`), and embedded newlines inside quoted fields.
 */
export function countCsvDataRows(csvText: string): number {
  const text = csvText.startsWith('\uFEFF') ? csvText.slice(1) : csvText;
  if (text.length === 0) return 0;

  let recordCount = 0;
  let inQuotes = false;
  let hasRecordChars = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          i += 1;
        } else {
          inQuotes = false;
        }
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
      hasRecordChars = true;
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') {
        i += 1;
      }
      if (hasRecordChars) {
        recordCount += 1;
        hasRecordChars = false;
      }
    } else if (ch === '\n') {
      if (hasRecordChars) {
        recordCount += 1;
        hasRecordChars = false;
      }
    } else {
      hasRecordChars = true;
    }
  }

  if (hasRecordChars) {
    recordCount += 1;
  }

  return Math.max(0, recordCount - 1);
}

function triggerBrowserDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Streams a CSV export in one authenticated HTTP request via the shared `api`
 * client, supports cancellation via `AbortSignal`, and triggers a browser file
 * download when at least one row matches.
 */
export async function downloadCsvExport(
  options: ExportDownloadOptions,
): Promise<ExportDownloadResult> {
  const profile: ExportProfile = options.profile ?? 'summary';
  const dateStamp = new Date().toISOString().slice(0, 10);
  const fallbackFilename = options.fallbackFilename ?? `${options.resource}_${dateStamp}.csv`;
  const path = buildExportPath(options.resource, profile, options.params);

  const response = await api.get(path, {
    signal: options.signal,
    timeout: false,
  });

  const rawLimit = Number(response.headers.get('X-Export-Limit') ?? String(DEFAULT_EXPORT_LIMIT));
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? rawLimit : DEFAULT_EXPORT_LIMIT;
  const filename = parseContentDispositionFilename(
    response.headers.get('Content-Disposition'),
    fallbackFilename,
  );

  const rowCountHeader = response.headers.get('X-Export-Row-Count');
  const truncatedHeader = response.headers.get('X-Export-Truncated');

  if (rowCountHeader !== null) {
    const rawCount = Number(rowCountHeader);
    const rowCount = Number.isFinite(rawCount) && rawCount >= 0 ? rawCount : 0;
    const truncated = truncatedHeader !== null ? truncatedHeader === 'true' : rowCount >= limit;

    if (rowCount === 0) {
      await response.body?.cancel().catch(() => {});
      return { rowCount: 0, truncated: false, limit, filename, downloaded: false };
    }

    const blob = await response.blob();
    triggerBrowserDownload(blob, filename);

    return { rowCount, truncated, limit, filename, downloaded: true };
  }

  const csvText = await response.text();
  const rowCount = countCsvDataRows(csvText);
  const truncated = truncatedHeader !== null ? truncatedHeader === 'true' : rowCount >= limit;

  if (rowCount === 0) {
    return { rowCount: 0, truncated: false, limit, filename, downloaded: false };
  }

  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8' });
  triggerBrowserDownload(blob, filename);

  return { rowCount, truncated, limit, filename, downloaded: true };
}
