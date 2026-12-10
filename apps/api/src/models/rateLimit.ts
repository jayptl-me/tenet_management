import { Schema, model, type Model } from 'mongoose';

export interface IRateLimitDocument {
  _id: string;
  count: number;
  resetAt: Date;
}

const rateLimitSchema = new Schema<IRateLimitDocument>({
  _id: { type: String, required: true },
  count: { type: Number, required: true, default: 0 },
  resetAt: { type: Date, required: true },
});

rateLimitSchema.index({ resetAt: 1 }, { expireAfterSeconds: 0 });

export const RateLimit: Model<IRateLimitDocument> = model<IRateLimitDocument>(
  'RateLimit',
  rateLimitSchema,
);
