import { describe, expect, it } from 'bun:test';
import { serverMessage } from './laundry-error';

function jsonResponse(body: unknown, status = 400): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('serverMessage', () => {
  it('returns the server error.message verbatim when present in a JSON response', async () => {
    const err = {
      response: jsonResponse(
        { success: false, error: { code: 'SLOT_FULL', message: 'This slot is full for today.' } },
        409,
      ),
    };

    expect(await serverMessage(err)).toBe('This slot is full for today.');
  });

  it('falls back to parseApiError when error.message is blank or missing', async () => {
    const err = {
      response: jsonResponse({ success: false, error: { code: 'SLOT_FULL', message: '   ' } }, 409),
    };

    const message = await serverMessage(err);
    expect(message).not.toBe('');
    expect(message.trim()).not.toBe('');
  });

  it('falls back to parseApiError when the response body is not valid JSON', async () => {
    const err = {
      response: new Response('Bad Gateway', { status: 502 }),
    };

    const message = await serverMessage(err);
    expect(message.length).toBeGreaterThan(0);
  });

  it('falls back to parseApiError for plain Error values', async () => {
    expect(await serverMessage(new Error('Network down'))).toBe('Network down');
  });
});
