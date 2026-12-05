/**
 * Change-password route -- the wrong-password path.
 *
 * Found by a capture run on 2026-12-05: mistyping your current password in the
 * app returned a 500 "An unexpected server error" instead of the route's own 400
 * "Current password is incorrect." Cause: the route loaded the user with a plain
 * `findById`, and `passwordHash` is `select: false` on the model, so bcrypt was
 * handed `undefined` and threw before the route could compare anything.
 *
 * The route's own 400 branch is unreachable without this test: login works
 * because `findByEmail` selects `+passwordHash` explicitly, so nothing else on
 * the app ever exercises the unselected read.
 */
import { describe, it, expect } from 'vitest';
import bcrypt from 'bcryptjs';
import { Hono } from 'hono';
import { User } from '../models/user.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import authRoutes from '../routes/auth.js';

const app = new Hono();
app.onError(globalErrorHandler);
const api = new Hono().basePath('/api/v1');
api.route('/auth', authRoutes);
app.route('/', api);

async function makeUser(password: string) {
  const n = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const user = await User.create({
    name: 'Password Test',
    email: `pw-${n}@example.com`,
    phone: '+919999999999',
    passwordHash: password,
    role: 'tenant',
  });
  const token = await signAccessToken({
    sub: String(user._id),
    role: 'tenant',
    email: user.email,
  });
  return { user, token };
}

function putPassword(token: string, body: Record<string, string>) {
  return app.request('/api/v1/auth/password', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
}

describe('PUT /auth/password', () => {
  it('answers 400 INVALID_PASSWORD for a wrong current password, not a 500', async () => {
    const { token } = await makeUser('correct-horse-battery');

    const res = await putPassword(token, {
      currentPassword: 'wrong-password',
      newPassword: 'a-brand-new-secret',
    });

    const body = (await res.json()) as {
      success: boolean;
      error?: { code?: string; message?: string };
    };

    expect(res.status).toBe(400);
    expect(body.success).toBe(false);
    expect(body.error?.code).toBe('INVALID_PASSWORD');
    expect(body.error?.message).toBe('Current password is incorrect.');
  });

  it('leaves the stored password untouched after a wrong current password', async () => {
    const { user, token } = await makeUser('correct-horse-battery');

    await putPassword(token, {
      currentPassword: 'wrong-password',
      newPassword: 'a-brand-new-secret',
    });

    const reread = await User.findById(user._id).select('+passwordHash');
    expect(reread).not.toBeNull();
    expect(await bcrypt.compare('correct-horse-battery', reread!.passwordHash)).toBe(true);
  });

  it('changes the password when the current one is right', async () => {
    const { user, token } = await makeUser('correct-horse-battery');

    const res = await putPassword(token, {
      currentPassword: 'correct-horse-battery',
      newPassword: 'a-brand-new-secret',
    });

    expect(res.status).toBe(200);

    const reread = await User.findById(user._id).select('+passwordHash');
    expect(await bcrypt.compare('a-brand-new-secret', reread!.passwordHash)).toBe(true);
    expect(await bcrypt.compare('correct-horse-battery', reread!.passwordHash)).toBe(false);
  });
});
