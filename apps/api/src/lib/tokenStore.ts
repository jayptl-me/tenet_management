import { randomUUID } from 'node:crypto';
import { RefreshToken } from '../models/refreshToken.js';

const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export async function createRefreshToken(userId: string): Promise<string> {
  const jti = randomUUID();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + REFRESH_TOKEN_TTL_MS);

  await RefreshToken.create({
    jti,
    userId,
    createdAt: now,
    expiresAt,
    revokedAt: null,
  });

  return jti;
}

export async function rotateRefreshToken(
  userId: string,
  oldJti: string,
): Promise<{ newJti: string } | { error: 'REUSE_DETECTED' }> {
  const now = new Date();
  // Atomically consume the single-use token only if it belongs to this user and is unrevoked.
  // Concurrent calls across replicas race on the same document and at most one transitions revokedAt.
  const consumed = await RefreshToken.findOneAndUpdate(
    { jti: oldJti, userId, revokedAt: null },
    { $set: { revokedAt: now, expiresAt: now } },
    { returnDocument: 'before' },
  ).lean();

  if (!consumed) {
    return { error: 'REUSE_DETECTED' };
  }

  if (consumed.expiresAt < now) {
    return { error: 'REUSE_DETECTED' };
  }

  const newJti = randomUUID();
  const expiresAt = new Date(now.getTime() + REFRESH_TOKEN_TTL_MS);
  await RefreshToken.create({
    jti: newJti,
    userId,
    createdAt: now,
    expiresAt,
    revokedAt: null,
  });

  return { newJti };
}

export async function revokeAllUserTokens(userId: string): Promise<number> {
  const now = new Date();
  const result = await RefreshToken.updateMany(
    { userId, revokedAt: null },
    { $set: { revokedAt: now, expiresAt: now } },
  );
  return result.modifiedCount ?? 0;
}

export async function verifyAndConsumeRefreshToken(userId: string, jti: string): Promise<boolean> {
  const now = new Date();
  const consumed = await RefreshToken.findOneAndUpdate(
    { jti, userId, revokedAt: null },
    { $set: { revokedAt: now, expiresAt: now } },
    { returnDocument: 'before' },
  ).lean();

  if (!consumed) return false;
  if (consumed.expiresAt < now) return false;
  return true;
}

export async function getTokenStoreStats(): Promise<{ totalTokens: number; totalUsers: number }> {
  const now = new Date();
  const filter = { revokedAt: null, expiresAt: { $gt: now } };
  const [totalTokens, distinctUsers] = await Promise.all([
    RefreshToken.countDocuments(filter),
    RefreshToken.distinct('userId', filter),
  ]);

  return {
    totalTokens,
    totalUsers: distinctUsers.length,
  };
}
