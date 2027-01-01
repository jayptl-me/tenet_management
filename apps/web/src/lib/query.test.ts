import { afterEach, describe, expect, it } from 'bun:test';
import { ApiQueryError, errorMessage, queryData, queryJson, shouldRetry } from './query';

const originalFetch = globalThis.fetch;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('ApiQueryError', () => {
  it('stores message, code, status, and sets name to ApiQueryError', () => {
    const err = new ApiQueryError('Tenant not found', 'TENANT_NOT_FOUND', 404);
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('ApiQueryError');
    expect(err.message).toBe('Tenant not found');
    expect(err.code).toBe('TENANT_NOT_FOUND');
    expect(err.status).toBe(404);
  });
});

describe('shouldRetry', () => {
  it('does not retry 4xx ApiQueryError responses', () => {
    expect(shouldRetry(0, new ApiQueryError('Bad input', 'VALIDATION_ERROR', 400))).toBe(false);
    expect(shouldRetry(0, new ApiQueryError('Missing', 'NOT_FOUND', 404))).toBe(false);
    expect(shouldRetry(0, new ApiQueryError('Unprocessable', 'INVALID_INPUT', 422))).toBe(false);
  });

  it('retries once on 5xx ApiQueryError responses', () => {
    const err500 = new ApiQueryError('Server error', 'HTTP_500', 500);
    const err503 = new ApiQueryError('Unavailable', 'SERVICE_UNAVAILABLE', 503);

    expect(shouldRetry(0, err500)).toBe(true);
    expect(shouldRetry(1, err500)).toBe(false);
    expect(shouldRetry(0, err503)).toBe(true);
    expect(shouldRetry(1, err503)).toBe(false);
  });

  it('retries once on network errors or ApiQueryError without status', () => {
    const netQueryErr = new ApiQueryError('Unable to connect', 'NETWORK_ERROR');
    const rawNetErr = new TypeError('Failed to fetch');

    expect(shouldRetry(0, netQueryErr)).toBe(true);
    expect(shouldRetry(1, netQueryErr)).toBe(false);
    expect(shouldRetry(0, rawNetErr)).toBe(true);
    expect(shouldRetry(1, rawNetErr)).toBe(false);
  });
});

describe('queryJson', () => {
  it('returns parsed JSON on a 200 response', async () => {
    globalThis.fetch = (async () => jsonResponse({ items: [1, 2, 3] })) as typeof fetch;

    const result = await queryJson<{ items: number[] }>('items', { retry: 0 });
    expect(result).toEqual({ items: [1, 2, 3] });
  });

  it('converts HTTP errors into ApiQueryError with parsed message, code, and status', async () => {
    globalThis.fetch = (async () =>
      jsonResponse(
        { success: false, error: { code: 'ROOM_NOT_FOUND', message: 'raw room error' } },
        404,
      )) as typeof fetch;

    try {
      await queryJson('rooms/missing', { retry: 0 });
      expect.unreachable('expected queryJson to throw ApiQueryError');
    } catch (error) {
      expect(error).toBeInstanceOf(ApiQueryError);
      const queryErr = error as ApiQueryError;
      expect(queryErr.code).toBe('ROOM_NOT_FOUND');
      expect(queryErr.status).toBe(404);
      expect(queryErr.message).toContain('room could not be found');
    }
  });

  it('converts network errors into ApiQueryError without status', async () => {
    globalThis.fetch = (async () => {
      throw new TypeError('Failed to fetch');
    }) as typeof fetch;

    try {
      await queryJson('rooms', { retry: 0 });
      expect.unreachable('expected queryJson to throw ApiQueryError');
    } catch (error) {
      expect(error).toBeInstanceOf(ApiQueryError);
      const queryErr = error as ApiQueryError;
      expect(queryErr.code).toBe('NETWORK_ERROR');
      expect(queryErr.status).toBeUndefined();
      expect(queryErr.message.toLowerCase()).toContain('connect');
    }
  });
});

describe('queryData', () => {
  it('unwraps the { success, data } envelope', async () => {
    globalThis.fetch = (async () =>
      jsonResponse({ success: true, data: { totalTenants: 14 } })) as typeof fetch;

    const data = await queryData<{ totalTenants: number }>('dashboard/summary', { retry: 0 });
    expect(data).toEqual({ totalTenants: 14 });
  });

  it('propagates ApiQueryError on failure', async () => {
    globalThis.fetch = (async () =>
      jsonResponse(
        { success: false, error: { code: 'HTTP_500', message: 'boom' } },
        500,
      )) as typeof fetch;

    try {
      await queryData('dashboard/summary', { retry: 0 });
      expect.unreachable('expected queryData to throw ApiQueryError');
    } catch (error) {
      expect(error).toBeInstanceOf(ApiQueryError);
      expect((error as ApiQueryError).status).toBe(500);
    }
  });
});

describe('errorMessage', () => {
  it('returns the message for Error and ApiQueryError instances', () => {
    expect(errorMessage(new Error('Something broke'))).toBe('Something broke');
    expect(errorMessage(new ApiQueryError('Room full', 'BED_OCCUPIED', 409))).toBe('Room full');
  });

  it('returns an empty string for non-Error values', () => {
    expect(errorMessage(null)).toBe('');
    expect(errorMessage(undefined)).toBe('');
    expect(errorMessage('plain string')).toBe('');
    expect(errorMessage({ message: 'not an Error' })).toBe('');
  });
});

import './errorParser.suite.ts';
