import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createRefreshToken,
  getTokenStoreStats,
  revokeAllUserTokens,
  rotateRefreshToken,
  verifyAndConsumeRefreshToken,
} from '../lib/tokenStore.js';
import { RefreshToken } from '../models/refreshToken.js';

const trackedUsers = new Set<string>();

function trackUser(userId: string): string {
  trackedUsers.add(userId);
  return userId;
}

describe('tokenStore', () => {
  afterEach(async () => {
    vi.useRealTimers();
    for (const userId of trackedUsers) {
      await revokeAllUserTokens(userId);
    }
    trackedUsers.clear();
  });

  it('creates refresh tokens and tracks stats per user', async () => {
    const userA = trackUser('user-a');
    const userB = trackUser('user-b');

    const jti1 = await createRefreshToken(userA);
    const jti2 = await createRefreshToken(userA);
    const jti3 = await createRefreshToken(userB);

    expect(jti1).not.toBe(jti2);
    expect(jti2).not.toBe(jti3);
    expect(await getTokenStoreStats()).toEqual({ totalTokens: 3, totalUsers: 2 });
  });

  it('persists refresh tokens in MongoDB with a 30-day TTL index', async () => {
    const userId = trackUser('user-persist');
    const jti = await createRefreshToken(userId);

    const doc = await RefreshToken.findOne({ jti }).lean();
    expect(doc).not.toBeNull();
    expect(doc?.userId).toBe(userId);
    const ttlMs = doc!.expiresAt.getTime() - doc!.createdAt.getTime();
    expect(ttlMs).toBe(30 * 24 * 60 * 60 * 1000);

    await RefreshToken.syncIndexes();
    const indexes = await RefreshToken.collection.indexes();
    const ttlIndex = indexes.find(
      (idx) => idx.key?.expiresAt === 1 && idx.expireAfterSeconds === 0,
    );
    expect(ttlIndex).toBeDefined();
  });

  it('rotates a valid refresh token and invalidates the old jti', async () => {
    const userId = trackUser('user-rotate-ok');
    const oldJti = await createRefreshToken(userId);

    const rotated = await rotateRefreshToken(userId, oldJti);
    expect('newJti' in rotated).toBe(true);
    if (!('newJti' in rotated)) return;

    expect(rotated.newJti).not.toBe(oldJti);
    expect(await getTokenStoreStats()).toEqual({ totalTokens: 1, totalUsers: 1 });

    // Reusing the old jti must be rejected without minting a replacement token
    const reused = await rotateRefreshToken(userId, oldJti);
    expect(reused).toEqual({ error: 'REUSE_DETECTED' });
    expect(await getTokenStoreStats()).toEqual({ totalTokens: 1, totalUsers: 1 });
  });

  it('enforces atomic single-use rotation under concurrent cross-replica requests', async () => {
    const userId = trackUser('user-concurrent-rotate');
    const jti = await createRefreshToken(userId);

    const results = await Promise.all([
      rotateRefreshToken(userId, jti),
      rotateRefreshToken(userId, jti),
    ]);

    const successes = results.filter((r) => 'newJti' in r);
    const failures = results.filter((r) => 'error' in r && r.error === 'REUSE_DETECTED');

    expect(successes).toHaveLength(1);
    expect(failures).toHaveLength(1);
    expect(await getTokenStoreStats()).toEqual({ totalTokens: 1, totalUsers: 1 });
  });

  it('rejects rotateRefreshToken for a mismatched userId without deleting the owner token or minting a new one', async () => {
    const ownerId = trackUser('user-owner');
    const attackerId = trackUser('user-attacker');
    const ownerJti = await createRefreshToken(ownerId);

    const result = await rotateRefreshToken(attackerId, ownerJti);
    expect(result).toEqual({ error: 'REUSE_DETECTED' });

    // Attacker must not have a token stored, and owner's token must remain intact
    expect(await getTokenStoreStats()).toEqual({ totalTokens: 1, totalUsers: 1 });
    expect(await verifyAndConsumeRefreshToken(ownerId, ownerJti)).toBe(true);
    expect(await getTokenStoreStats()).toEqual({ totalTokens: 0, totalUsers: 0 });
  });

  it('rejects rotateRefreshToken for an expired token without minting a replacement token', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const start = new Date('2026-01-01T00:00:00.000Z');
    vi.setSystemTime(start);

    const userId = trackUser('user-expired');
    const expiredJti = await createRefreshToken(userId);

    // Advance past the 30-day TTL
    vi.setSystemTime(new Date(start.getTime() + 31 * 24 * 60 * 60 * 1000));

    const result = await rotateRefreshToken(userId, expiredJti);
    expect(result).toEqual({ error: 'REUSE_DETECTED' });
    expect(await getTokenStoreStats()).toEqual({ totalTokens: 0, totalUsers: 0 });
  });

  it('verifyAndConsumeRefreshToken consumes a valid token once and rejects wrong user or expired tokens', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const start = new Date('2026-02-01T00:00:00.000Z');
    vi.setSystemTime(start);

    const userA = trackUser('user-consume-a');
    const userB = trackUser('user-consume-b');
    const jti = await createRefreshToken(userA);

    expect(await verifyAndConsumeRefreshToken(userB, jti)).toBe(false);
    expect(await verifyAndConsumeRefreshToken(userA, jti)).toBe(true);
    expect(await verifyAndConsumeRefreshToken(userA, jti)).toBe(false);

    const expiringJti = await createRefreshToken(userA);
    vi.setSystemTime(new Date(start.getTime() + 31 * 24 * 60 * 60 * 1000));
    expect(await verifyAndConsumeRefreshToken(userA, expiringJti)).toBe(false);
    expect(await getTokenStoreStats()).toEqual({ totalTokens: 0, totalUsers: 0 });
  });

  it('revokeAllUserTokens removes only the target user tokens and returns the revoked count', async () => {
    const userA = trackUser('user-revoke-a');
    const userB = trackUser('user-revoke-b');

    await createRefreshToken(userA);
    await createRefreshToken(userA);
    const bJti = await createRefreshToken(userB);

    expect(await revokeAllUserTokens(userA)).toBe(2);
    expect(await revokeAllUserTokens(userA)).toBe(0);
    expect(await getTokenStoreStats()).toEqual({ totalTokens: 1, totalUsers: 1 });
    expect(await verifyAndConsumeRefreshToken(userB, bJti)).toBe(true);
  });
});
