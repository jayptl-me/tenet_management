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
    status: 'active',
    createdAt: now,
    expiresAt,
  });

  return jti;
}

export async function rotateRefreshToken(
  userId: string,
  oldJti: string,
): Promise<{ newJti: string } | { error: 'REUSE_DETECTED' }> {
  const now = new Date();

  const transitioned = await RefreshToken.findOneAndUpdate(
    {
      jti: oldJti,
      userId,
      status: 'active',
      expiresAt: { $gt: now },
    },
    {
      $set: { status: 'rotated' },
    },
    { returnDocument: 'before' },
  );

  if (!transitioned) {
    await revokeAllUserTokens(userId);
    return { error: 'REUSE_DETECTED' };
  }

  const newJti = await createRefreshToken(userId);
  return { newJti };
}

export async function revokeAllUserTokens(userId: string): Promise<number> {
  const result = await RefreshToken.updateMany(
    { userId, status: 'active' },
    { $set: { status: 'revoked' } },
  );
  return result.modifiedCount;
}

export async function verifyAndConsumeRefreshToken(userId: string, jti: string): Promise<boolean> {
  const now = new Date();
  const consumed = await RefreshToken.findOneAndUpdate(
    {
      jti,
      userId,
      status: 'active',
      expiresAt: { $gt: now },
    },
    {
      $set: { status: 'rotated' },
    },
    { returnDocument: 'before' },
  );
  return consumed !== null;
}

export async function getTokenStoreStats(): Promise<{ totalTokens: number; totalUsers: number }> {
  const now = new Date();
  const activeFilter = { status: 'active' as const, expiresAt: { $gt: now } };
  const [totalTokens, distinctUsers] = await Promise.all([
    RefreshToken.countDocuments(activeFilter),
    RefreshToken.distinct('userId', activeFilter),
  ]);

  return {
    totalTokens,
    totalUsers: distinctUsers.length,
  };
}
