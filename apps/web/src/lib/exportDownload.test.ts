import { describe, expect, it } from 'bun:test';
import {
  buildExportPath,
  formatExportResultMessage,
  isExportAbortError,
  parseContentDispositionFilename,
} from './exportDownload';

describe('exportDownload helpers', () => {
  it('parses Content-Disposition filenames with fallback', () => {
    expect(
      parseContentDispositionFilename(
        'attachment; filename="payments_export_2026-12-11.csv"',
        'fallback.csv',
      ),
    ).toBe('payments_export_2026-12-11.csv');

    expect(
      parseContentDispositionFilename(
        "attachment; filename*=UTF-8''audit-logs_export_2026-12-11.csv",
        'fallback.csv',
      ),
    ).toBe('audit-logs_export_2026-12-11.csv');

    expect(parseContentDispositionFilename(null, 'fallback.csv')).toBe('fallback.csv');
  });

  it('builds export paths with profile and active filters while omitting page/limit', () => {
    const params = new URLSearchParams({
      page: '3',
      limit: '100',
      status: 'open',
      category: 'water',
      search: '',
    });
    expect(buildExportPath('complaints', 'summary', params)).toBe(
      'exports/complaints?profile=summary&status=open&category=water',
    );

    expect(
      buildExportPath('audit-logs', 'full', {
        action: 'export',
        resource: undefined,
        fromDate: '2026-01-01',
      }),
    ).toBe('exports/audit-logs?profile=full&action=export&fromDate=2026-01-01');
  });

  it('detects AbortError instances cleanly', () => {
    const domAbort = new DOMException('Aborted', 'AbortError');
    expect(isExportAbortError(domAbort)).toBe(true);
    expect(isExportAbortError(new Error('Network failed'))).toBe(false);
    expect(isExportAbortError(null)).toBe(false);
  });

  it('formats declarative office-voice export messages for empty, complete, and capped runs', () => {
    expect(
      formatExportResultMessage(
        { rowCount: 0, truncated: false, limit: 50_000, filename: 'a.csv', downloaded: false },
        'payments',
      ),
    ).toBe('Nothing to export: no payments match these filters.');

    expect(
      formatExportResultMessage(
        { rowCount: 245, truncated: false, limit: 50_000, filename: 'a.csv', downloaded: true },
        'payments',
      ),
    ).toBe('Exported 245 payments for these filters.');

    const capped = formatExportResultMessage(
      { rowCount: 50_000, truncated: true, limit: 50_000, filename: 'a.csv', downloaded: true },
      'audit entries',
    );
    expect(capped).toContain('50,000');
    expect(capped).toContain('limit');
    expect(capped).not.toContain('!');
  });
});
