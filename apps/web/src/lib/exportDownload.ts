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

  const rawCount = Number(response.headers.get('X-Export-Row-Count') ?? '0');
  const rowCount = Number.isFinite(rawCount) && rawCount >= 0 ? rawCount : 0;
  const truncated = response.headers.get('X-Export-Truncated') === 'true';
  const rawLimit = Number(response.headers.get('X-Export-Limit') ?? String(DEFAULT_EXPORT_LIMIT));
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? rawLimit : DEFAULT_EXPORT_LIMIT;
  const filename = parseContentDispositionFilename(
    response.headers.get('Content-Disposition'),
    fallbackFilename,
  );

  if (rowCount === 0) {
    await response.body?.cancel().catch(() => {});
    return { rowCount: 0, truncated: false, limit, filename, downloaded: false };
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return { rowCount, truncated, limit, filename, downloaded: true };
}
