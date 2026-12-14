import { describe, it, expect } from 'vitest';
import { Hono } from 'hono';
import mongoose from 'mongoose';
import { buildErrorResponse } from '../lib/errors.js';

describe('buildErrorResponse', () => {
  it('maps BSONError from invalid ObjectId construction to 400 INVALID_INPUT', async () => {
    const app = new Hono();
    app.get('/bson', (c) => {
      try {
        // Throws BSONError for non-24-hex strings
        new mongoose.Types.ObjectId('not-a-valid-object-id');
      } catch (err) {
        return buildErrorResponse(c, err);
      }
      return c.json({ success: true });
    });

    const res = await app.request('/bson');
    expect(res.status).toBe(400);
    const body = (await res.json()) as {
      success: boolean;
      error: { code: string; message: string };
    };
    expect(body.success).toBe(false);
    expect(body.error.code).toBe('INVALID_INPUT');
  });

  it('maps CastError to 400 INVALID_INPUT', async () => {
    const app = new Hono();
    app.get('/cast', (c) => {
      const castErr = Object.assign(new Error('Cast to ObjectId failed'), {
        name: 'CastError',
        path: '_id',
        value: 'bad-id',
      });
      return buildErrorResponse(c, castErr);
    });

    const res = await app.request('/cast');
    expect(res.status).toBe(400);
    const body = (await res.json()) as {
      success: boolean;
      error: { code: string; message: string };
    };
    expect(body.success).toBe(false);
    expect(body.error.code).toBe('INVALID_INPUT');
  });
});
