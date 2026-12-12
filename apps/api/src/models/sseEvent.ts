import mongoose, { Schema, model, type Model, type Types } from 'mongoose';
import type { SSEEventType } from '@pg/types';

export interface ISseEventDocument {
  _id: Types.ObjectId;
  event: SSEEventType;
  data: unknown;
  timestamp: string;
  sourceInstanceId: string;
  createdAt: Date;
}

const sseEventSchema = new Schema<ISseEventDocument>({
  event: { type: String, required: true },
  data: { type: Schema.Types.Mixed },
  timestamp: { type: String, required: true },
  sourceInstanceId: { type: String, required: true },
  createdAt: { type: Date, required: true, default: () => new Date() },
});

// Keep transient SSE fanout collection bounded to 60 seconds
sseEventSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 });

export const SseEvent: Model<ISseEventDocument> =
  (mongoose.models.SseEvent as Model<ISseEventDocument> | undefined) ??
  model<ISseEventDocument>('SseEvent', sseEventSchema);
