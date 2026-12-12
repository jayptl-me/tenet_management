import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createRefreshToken,
  getTokenStoreStats,
  revokeAllUserTokens,
  rotateRefreshToken,
  verifyAndConsumeRefreshToken,
} from '../lib/tokenStore.js';

const trackedUsers = new Set<string>();

function trackUser(userId: string): string {
  trackedUsers.add(userId);
  return userId;
}

describe('tokenStore', () => {
  afterEach(() => {
    vi.useRealTimers();
    for (const userId of trackedUsers) {
      revokeAllUserTokens(userId);
    }
    trackedUsers.clear();
  });

  it('creates refresh tokens and tracks stats per user', () => {
    const userA = trackUser('user-a');
    const userB = trackUser('user-b');

    const jti1 = createRefreshToken(userA);
    const jti2 = createRefreshToken(userA);
    const jti3 = createRefreshToken(userB);

    expect(jti1).not.toBe(jti2);
    expect(jti2).not.toBe(jti3);
    expect(getTokenStoreStats()).toEqual({ totalTokens: 3, totalUsers: 2 });
  });

  it('rotates a valid refresh token and invalidates the old jti', () => {
    const userId = trackUser('user-rotate-ok');
    const oldJti = createRefreshToken(userId);

    const rotated = rotateRefreshToken(userId, oldJti);
    expect('newJti' in rotated).toBe(true);
    if (!('newJti' in rotated)) return;

    expect(rotated.newJti).not.toBe(oldJti);
    expect(getTokenStoreStats()).toEqual({ totalTokens: 1, totalUsers: 1 });

    // Reusing the old jti must be rejected without minting a replacement token
    const reused = rotateRefreshToken(userId, oldJti);
    expect(reused).toEqual({ error: 'REUSE_DETECTED' });
    expect(getTokenStoreStats()).toEqual({ totalTokens: 1, totalUsers: 1 });
  });

  it('rejects rotateRefreshToken for a mismatched userId without deleting the owner token or minting a new one', () => {
    const ownerId = trackUser('user-owner');
    const attackerId = trackUser('user-attacker');
    const ownerJti = createRefreshToken(ownerId);

    const result = rotateRefreshToken(attackerId, ownerJti);
    expect(result).toEqual({ error: 'REUSE_DETECTED' });

    // Attacker must not have a token stored, and owner's token must remain intact
    expect(getTokenStoreStats()).toEqual({ totalTokens: 1, totalUsers: 1 });
    expect(verifyAndConsumeRefreshToken(ownerId, ownerJti)).toBe(true);
    expect(getTokenStoreStats()).toEqual({ totalTokens: 0, totalUsers: 0 });
  });

  it('rejects rotateRefreshToken for an expired token without minting a replacement token', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const start = new Date('2026-01-01T00:00:00.000Z');
    vi.setSystemTime(start);

    const userId = trackUser('user-expired');
    const expiredJti = createRefreshToken(userId);

    // Advance past the 30-day TTL
    vi.setSystemTime(new Date(start.getTime() + 31 * 24 * 60 * 60 * 1000));

    const result = rotateRefreshToken(userId, expiredJti);
    expect(result).toEqual({ error: 'REUSE_DETECTED' });
    expect(getTokenStoreStats()).toEqual({ totalTokens: 0, totalUsers: 0 });
  });

  it('verifyAndConsumeRefreshToken consumes a valid token once and rejects wrong user or expired tokens', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const start = new Date('2026-02-01T00:00:00.000Z');
    vi.setSystemTime(start);

    const userA = trackUser('user-consume-a');
    const userB = trackUser('user-consume-b');
    const jti = createRefreshToken(userA);

    expect(verifyAndConsumeRefreshToken(userB, jti)).toBe(false);
    expect(verifyAndConsumeRefreshToken(userA, jti)).toBe(true);
    expect(verifyAndConsumeRefreshToken(userA, jti)).toBe(false);

    const expiringJti = createRefreshToken(userA);
    vi.setSystemTime(new Date(start.getTime() + 31 * 24 * 60 * 60 * 1000));
    expect(verifyAndConsumeRefreshToken(userA, expiringJti)).toBe(false);
    expect(getTokenStoreStats()).toEqual({ totalTokens: 0, totalUsers: 0 });
  });

  it('revokeAllUserTokens removes only the target user tokens and returns the revoked count', () => {
    const userA = trackUser('user-revoke-a');
    const userB = trackUser('user-revoke-b');

    createRefreshToken(userA);
    createRefreshToken(userA);
    const bJti = createRefreshToken(userB);

    expect(revokeAllUserTokens(userA)).toBe(2);
    expect(revokeAllUserTokens(userA)).toBe(0);
    expect(getTokenStoreStats()).toEqual({ totalTokens: 1, totalUsers: 1 });
    expect(verifyAndConsumeRefreshToken(userB, bJti)).toBe(true);
  });
});
