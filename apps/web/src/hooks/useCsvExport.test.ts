import { describe, expect, it } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ExportDownloadOptions, ExportDownloadResult } from '@/lib/exportDownload';
import {
  CSV_EXPORT_CANCELLED_MESSAGE,
  executeCsvExport,
  useCsvExport,
  type UseCsvExportResult,
} from './useCsvExport';

describe('useCsvExport', () => {
  it('initializes with exporting=false and handler functions when rendered', () => {
    let captured: UseCsvExportResult | null = null;
    function Harness() {
      captured = useCsvExport({ resource: 'assets', nounPlural: 'assets' });
      return null;
    }

    renderToStaticMarkup(createElement(Harness));

    expect(captured).not.toBeNull();
    expect(captured!.exporting).toBe(false);
    expect(typeof captured!.handleExportCsv).toBe('function');
    expect(typeof captured!.handleCancelExport).toBe('function');
  });

  it('tracks loading state, builds lazy params, and formats a successful export message', async () => {
    const abortRef: { current: AbortController | null } = { current: null };
    const loadingStates: boolean[] = [];
    let started = false;
    let receivedOptions: ExportDownloadOptions | null = null;
    let successPayload: { result: ExportDownloadResult; message: string } | null = null;

    const fakeResult: ExportDownloadResult = {
      rowCount: 42,
      truncated: false,
      limit: 50_000,
      filename: 'assets_2026-12-14.csv',
      downloaded: true,
    };

    await executeCsvExport(
      abortRef,
      (value) => loadingStates.push(value),
      {
        resource: 'assets',
        profile: 'full',
        nounPlural: 'assets',
        fallbackFilename: 'custom-assets.csv',
        getParams: () => new URLSearchParams({ status: 'active' }),
        onStart: () => {
          started = true;
        },
        onSuccess: (result, message) => {
          successPayload = { result, message };
        },
      },
      async (opts) => {
        receivedOptions = opts;
        expect(abortRef.current).not.toBeNull();
        expect(opts.signal).toBe(abortRef.current!.signal);
        return fakeResult;
      },
    );

    expect(started).toBe(true);
    expect(loadingStates).toEqual([true, false]);
    expect(abortRef.current).toBeNull();
    expect(receivedOptions!.resource).toBe('assets');
    expect(receivedOptions!.profile).toBe('full');
    expect(receivedOptions!.fallbackFilename).toBe('custom-assets.csv');
    expect((receivedOptions!.params as URLSearchParams).get('status')).toBe('active');
    expect(successPayload).toEqual({
      result: fakeResult,
      message: 'Exported 42 assets for these filters.',
    });
  });

  it('handles empty export results (rowCount === 0)', async () => {
    const abortRef: { current: AbortController | null } = { current: null };
    let message = '';
    let downloaded = true;

    await executeCsvExport(
      abortRef,
      () => {},
      {
        resource: 'notices',
        nounPlural: 'notices',
        onSuccess: (result, msg) => {
          downloaded = result.downloaded;
          message = msg;
        },
      },
      async () => ({
        rowCount: 0,
        truncated: false,
        limit: 50_000,
        filename: 'notices.csv',
        downloaded: false,
      }),
    );

    expect(downloaded).toBe(false);
    expect(message).toBe('Nothing to export: no notices match these filters.');
  });

  it('handles truncated export results', async () => {
    const abortRef: { current: AbortController | null } = { current: null };
    let truncated = false;
    let message = '';

    await executeCsvExport(
      abortRef,
      () => {},
      {
        resource: 'audit-logs',
        nounPlural: 'audit logs',
        onSuccess: (result, msg) => {
          truncated = result.truncated;
          message = msg;
        },
      },
      async () => ({
        rowCount: 50_000,
        truncated: true,
        limit: 50_000,
        filename: 'audit-logs.csv',
        downloaded: true,
      }),
    );

    expect(truncated).toBe(true);
    expect(message).toBe(
      'Exported 50,000 audit logs (capped at the 50,000-row limit). Narrow the filters to export the remaining rows.',
    );
  });

  it('aborts in-flight export and invokes onCancel with cancellation message', async () => {
    const abortRef: { current: AbortController | null } = { current: null };
    const loadingStates: boolean[] = [];
    let cancelMessage = '';
    let errorCalled = false;

    const exportPromise = executeCsvExport(
      abortRef,
      (value) => loadingStates.push(value),
      {
        resource: 'visitors',
        nounPlural: 'passes',
        onCancel: (msg) => {
          cancelMessage = msg;
        },
        onError: () => {
          errorCalled = true;
        },
      },
      ({ signal }) =>
        new Promise((_resolve, reject) => {
          signal?.addEventListener('abort', () => {
            reject(new DOMException('The operation was aborted.', 'AbortError'));
          });
        }),
    );

    expect(abortRef.current).not.toBeNull();
    abortRef.current!.abort();
    await exportPromise;

    expect(cancelMessage).toBe(CSV_EXPORT_CANCELLED_MESSAGE);
    expect(errorCalled).toBe(false);
    expect(loadingStates).toEqual([true, false]);
    expect(abortRef.current).toBeNull();
  });

  it('parses API errors through parseApiError by default and supports custom parseError', async () => {
    const abortRef: { current: AbortController | null } = { current: null };
    let defaultErrorMessage = '';

    await executeCsvExport(
      abortRef,
      () => {},
      {
        resource: 'notifications',
        nounPlural: 'notifications',
        onError: (msg) => {
          defaultErrorMessage = msg;
        },
      },
      async () => {
        throw new Error('Failed to fetch');
      },
    );

    expect(defaultErrorMessage.length).toBeGreaterThan(0);

    let customErrorMessage = '';
    await executeCsvExport(
      abortRef,
      () => {},
      {
        resource: 'laundry-slots',
        nounPlural: 'slots',
        parseError: () => 'Custom server validation reason',
        onError: (msg) => {
          customErrorMessage = msg;
        },
      },
      async () => {
        throw new Error('boom');
      },
    );

    expect(customErrorMessage).toBe('Custom server validation reason');
  });

  it('does not clear abortRef if a newer export controller replaced it', async () => {
    const abortRef: { current: AbortController | null } = { current: null };
    const newerController = new AbortController();

    await executeCsvExport(
      abortRef,
      () => {},
      {
        resource: 'payments',
        nounPlural: 'payments',
      },
      async () => {
        abortRef.current = newerController;
        return {
          rowCount: 1,
          truncated: false,
          limit: 50_000,
          filename: 'payments.csv',
          downloaded: true,
        };
      },
    );

    expect(abortRef.current).toBe(newerController);
  });
});
