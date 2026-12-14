import { afterEach, describe, expect, it } from 'bun:test';
import {
  buildExportPath,
  countCsvDataRows,
  downloadCsvExport,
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

  it('counts RFC-4180 CSV data rows accurately across BOM, CRLF/LF, quotes, and embedded newlines', () => {
    expect(countCsvDataRows('')).toBe(0);
    expect(countCsvDataRows('\uFEFF')).toBe(0);
    expect(countCsvDataRows('"Timestamp","Action"\r\n')).toBe(0);
    expect(countCsvDataRows('\uFEFF"Timestamp","Action"')).toBe(0);

    // Standard CRLF and LF rows
    expect(countCsvDataRows('"A","B"\r\n"1","2"\r\n"3","4"\r\n')).toBe(2);
    expect(countCsvDataRows('"A","B"\n"1","2"\n"3","4"')).toBe(2);

    // Embedded newlines and escaped quotes inside quoted cells
    const multilineCsv =
      '\uFEFF"Title","Notes"\r\n' +
      '"Pipe leak","Line 1\r\nLine 2 with ""quoted"" text\nLine 3"\r\n' +
      '"Light bulb","Replaced"\r\n';
    expect(countCsvDataRows(multilineCsv)).toBe(2);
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

describe('downloadCsvExport', () => {
  const originalFetch = globalThis.fetch;
  const originalDocument = globalThis.document;
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  function mockBrowserDownload() {
    const clicks: Array<{ href: string; download: string }> = [];
    const attrs = new Map<string, string>();
    const fakeLink = {
      setAttribute: (k: string, v: string) => attrs.set(k, v),
      click: () => {
        clicks.push({
          href: attrs.get('href') ?? '',
          download: attrs.get('download') ?? '',
        });
      },
    };
    const fakeDocument = {
      createElement: () => fakeLink,
      body: {
        appendChild: () => {},
        removeChild: () => {},
      },
    };
    (globalThis as unknown as { document: unknown }).document = fakeDocument;
    URL.createObjectURL = () => 'blob:tenet-test-export';
    URL.revokeObjectURL = () => {};
    return { clicks };
  }

  function stubFetchResponse(body: string, headers: Record<string, string>) {
    globalThis.fetch = (async () =>
      new Response(body, {
        status: 200,
        headers,
      })) as unknown as typeof fetch;
  }

  afterEach(() => {
    globalThis.fetch = originalFetch;
    (globalThis as unknown as { document: unknown }).document = originalDocument;
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  });

  it('counts rows from the streamed CSV body when X-Export-Row-Count is absent', async () => {
    const { clicks } = mockBrowserDownload();
    const csv =
      '"Title","Notes"\r\n' + '"Leak","Line 1\nLine 2"\r\n' + '"Bulb","Changed ""twice"""\r\n';

    stubFetchResponse(csv, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="complaints_export_2026-12-14.csv"',
      'X-Export-Limit': '50000',
    });

    const result = await downloadCsvExport({ resource: 'complaints', profile: 'summary' });
    expect(result).toEqual({
      rowCount: 2,
      truncated: false,
      limit: 50_000,
      filename: 'complaints_export_2026-12-14.csv',
      downloaded: true,
    });
    expect(clicks).toHaveLength(1);
    expect(clicks[0]?.download).toBe('complaints_export_2026-12-14.csv');
  });

  it('infers truncation when counted rows reach X-Export-Limit', async () => {
    const { clicks } = mockBrowserDownload();
    const csv = '"ID"\r\n"1"\r\n"2"\r\n"3"\r\n';

    stubFetchResponse(csv, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="audit-logs_export_2026-12-14.csv"',
      'X-Export-Limit': '3',
    });

    const result = await downloadCsvExport({ resource: 'audit-logs', profile: 'summary' });
    expect(result.rowCount).toBe(3);
    expect(result.truncated).toBe(true);
    expect(result.limit).toBe(3);
    expect(result.downloaded).toBe(true);
    expect(clicks).toHaveLength(1);
  });

  it('skips browser download when header-only CSV has zero data rows', async () => {
    const { clicks } = mockBrowserDownload();
    const csv = '"Timestamp","Action","Resource"\r\n';

    stubFetchResponse(csv, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="audit-logs_export_2026-12-14.csv"',
      'X-Export-Limit': '50000',
    });

    const result = await downloadCsvExport({ resource: 'audit-logs', profile: 'summary' });
    expect(result).toEqual({
      rowCount: 0,
      truncated: false,
      limit: 50_000,
      filename: 'audit-logs_export_2026-12-14.csv',
      downloaded: false,
    });
    expect(clicks).toHaveLength(0);
  });

  it('preserves header-based counts when X-Export-Row-Count is present', async () => {
    const { clicks } = mockBrowserDownload();
    const csv = '"Timestamp","Action"\r\n"2026-12-14","update"\r\n';

    stubFetchResponse(csv, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="audit-logs_export_2026-12-14.csv"',
      'X-Export-Row-Count': '250',
      'X-Export-Truncated': 'true',
      'X-Export-Limit': '250',
    });

    const result = await downloadCsvExport({ resource: 'audit-logs', profile: 'summary' });
    expect(result).toEqual({
      rowCount: 250,
      truncated: true,
      limit: 250,
      filename: 'audit-logs_export_2026-12-14.csv',
      downloaded: true,
    });
    expect(clicks).toHaveLength(1);
  });
});
