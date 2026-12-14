import mongoose, { Schema, model, type Document, type Model, type Types } from 'mongoose';
import { SSE_EVENT_TYPES, type SSEEventType } from '@pg/types';

export interface IWebhookSubscriptionDocument extends Document {
  id: string;
  name: string;
  description?: string;
  url: string;
  events: SSEEventType[];
  secret: string;
  isActive: boolean;
  createdBy: Types.ObjectId;
  archivedAt?: Date | null;
  archivedBy?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const webhookSubscriptionSchema = new Schema<IWebhookSubscriptionDocument>(
  {
    name: {
      type: String,
      required: [true, 'Webhook subscription name is required'],
      trim: true,
      maxlength: [120, 'Name cannot exceed 120 characters'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [500, 'Description cannot exceed 500 characters'],
    },
    url: {
      type: String,
      required: [true, 'Webhook URL is required'],
      trim: true,
      maxlength: [2048, 'Webhook URL cannot exceed 2048 characters'],
    },
    events: {
      type: [String],
      enum: SSE_EVENT_TYPES,
      required: true,
      validate: {
        validator: (value: string[]) => Array.isArray(value) && value.length > 0,
        message: 'At least one event type is required',
      },
    },
    secret: {
      type: String,
      required: [true, 'Signing secret is required'],
      select: false,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Creator user reference is required'],
    },
    archivedAt: {
      type: Date,
      default: null,
    },
    archivedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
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
        delete ret.secret;
        return ret;
      },
    },
    toObject: { virtuals: true },
  },
);

webhookSubscriptionSchema.index({ isActive: 1, archivedAt: 1, events: 1 });
webhookSubscriptionSchema.index({ archivedAt: 1, createdAt: -1 });

export const WebhookSubscription: Model<IWebhookSubscriptionDocument> =
  (mongoose.models.WebhookSubscription as Model<IWebhookSubscriptionDocument> | undefined) ??
  model<IWebhookSubscriptionDocument>('WebhookSubscription', webhookSubscriptionSchema);
