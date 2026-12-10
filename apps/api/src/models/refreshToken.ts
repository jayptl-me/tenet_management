import { Schema, model, type Model } from 'mongoose';

export type RefreshTokenStatus = 'active' | 'rotated' | 'revoked';

export interface IRefreshTokenDocument {
  jti: string;
  userId: string;
  status: RefreshTokenStatus;
  createdAt: Date;
  expiresAt: Date;
}

const refreshTokenSchema = new Schema<IRefreshTokenDocument>({
  jti: { type: String, required: true, unique: true },
  userId: { type: String, required: true, index: true },
  status: {
    type: String,
    enum: ['active', 'rotated', 'revoked'],
    default: 'active',
    required: true,
  },
  createdAt: { type: Date, default: Date.now, required: true },
  expiresAt: { type: Date, required: true },
});

refreshTokenSchema.index({ userId: 1, status: 1 });
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const RefreshToken: Model<IRefreshTokenDocument> = model<IRefreshTokenDocument>(
  'RefreshToken',
  refreshTokenSchema,
);
