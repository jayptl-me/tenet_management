import mongoose, { Schema, model, type Document, type Model, type Types } from 'mongoose';
import {
  SSE_EVENT_TYPES,
  WEBHOOK_DELIVERY_STATUSES,
  type SSEEventType,
  type WebhookDeliveryStatus,
} from '@pg/types';

export interface IWebhookAttemptRecord {
  attempt: number;
  attemptedAt: Date;
  statusCode?: number;
  error?: string;
  durationMs: number;
}

export interface IWebhookDeliveryDocument extends Document {
  id: string;
  subscriptionId: Types.ObjectId;
  event: SSEEventType;
  eventId: string;
  payload: unknown;
  status: WebhookDeliveryStatus;
  attempts: number;
  maxAttempts: number;
  nextAttemptAt: Date;
  lastAttemptAt?: Date | null;
  deliveredAt?: Date | null;
  lastStatusCode?: number | null;
  lastError?: string | null;
  lastResponseBody?: string | null;
  attemptHistory: IWebhookAttemptRecord[];
  isTest: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const attemptRecordSchema = new Schema<IWebhookAttemptRecord>(
  {
    attempt: { type: Number, required: true },
    attemptedAt: { type: Date, required: true },
    statusCode: { type: Number },
    error: { type: String },
    durationMs: { type: Number, required: true },
  },
  { _id: false },
);

const webhookDeliverySchema = new Schema<IWebhookDeliveryDocument>(
  {
    subscriptionId: {
      type: Schema.Types.ObjectId,
      ref: 'WebhookSubscription',
      required: true,
    },
    event: {
      type: String,
      enum: SSE_EVENT_TYPES,
      required: true,
    },
    eventId: {
      type: String,
      required: true,
    },
    payload: {
      type: Schema.Types.Mixed,
      default: {},
    },
    status: {
      type: String,
      enum: WEBHOOK_DELIVERY_STATUSES,
      default: 'pending',
    },
    attempts: {
      type: Number,
      default: 0,
    },
    maxAttempts: {
      type: Number,
      default: 5,
    },
    nextAttemptAt: {
      type: Date,
      default: () => new Date(),
    },
    lastAttemptAt: {
      type: Date,
      default: null,
    },
    deliveredAt: {
      type: Date,
      default: null,
    },
    lastStatusCode: {
      type: Number,
      default: null,
    },
    lastError: {
      type: String,
      default: null,
    },
    lastResponseBody: {
      type: String,
      default: null,
    },
    attemptHistory: {
      type: [attemptRecordSchema],
      default: [],
    },
    isTest: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform(_doc, ret: Record<string, unknown>) {
        ret.id = String(ret._id ?? '');
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
    toObject: { virtuals: true },
  },
);

// Durable outbox & delivery audit history — intentionally NO TTL index.
webhookDeliverySchema.index({ status: 1, nextAttemptAt: 1 });
webhookDeliverySchema.index({ subscriptionId: 1, createdAt: -1 });
webhookDeliverySchema.index({ event: 1, createdAt: -1 });

export const WebhookDelivery: Model<IWebhookDeliveryDocument> =
  (mongoose.models.WebhookDelivery as Model<IWebhookDeliveryDocument> | undefined) ??
  model<IWebhookDeliveryDocument>('WebhookDelivery', webhookDeliverySchema);
