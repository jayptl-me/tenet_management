import mongoose, { type ClientSession } from 'mongoose';

/**
 * Execute a callback inside a MongoDB multi-document transaction.
 * Always closes the session in a `finally` block on both commit and abort.
 */
export async function withTransaction<T>(fn: (session: ClientSession) => Promise<T>): Promise<T> {
  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}
