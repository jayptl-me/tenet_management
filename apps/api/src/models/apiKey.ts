import mongoose, { Schema, model, type Document, type Model, type Types } from 'mongoose';
import { API_KEY_SCOPES, type ApiKeyScope } from '@pg/types';

export interface IApiKeyDocument extends Document {
  id: string;
  name: string;
  description?: string;
  prefix: string;
  keyHash: string;
  scopes: ApiKeyScope[];
  createdBy: Types.ObjectId;
  rateLimitPerMinute: number;
  expiresAt?: Date | null;
  lastUsedAt?: Date | null;
  revokedAt?: Date | null;
  revokedBy?: Types.ObjectId | null;
  rotatedFromId?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const apiKeySchema = new Schema<IApiKeyDocument>(
  {
    name: {
      type: String,
      required: [true, 'API key name is required'],
      trim: true,
      maxlength: [120, 'API key name cannot exceed 120 characters'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [500, 'Description cannot exceed 500 characters'],
    },
    prefix: {
      type: String,
      required: [true, 'Key prefix is required'],
      trim: true,
    },
    keyHash: {
      type: String,
      required: [true, 'Key hash is required'],
      unique: true,
      select: false,
    },
    scopes: {
      type: [String],
      enum: API_KEY_SCOPES,
      required: true,
      validate: {
        validator: (value: string[]) => Array.isArray(value) && value.length > 0,
        message: 'At least one scope is required',
      },
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Creator user reference is required'],
    },
    rateLimitPerMinute: {
      type: Number,
      default: 120,
      min: [1, 'Rate limit must be at least 1 request per minute'],
      max: [10000, 'Rate limit cannot exceed 10,000 requests per minute'],
    },
    expiresAt: {
      type: Date,
      default: null,
    },
    lastUsedAt: {
      type: Date,
      default: null,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
    revokedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    rotatedFromId: {
      type: Schema.Types.ObjectId,
      ref: 'ApiKey',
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
        delete ret.keyHash;
        return ret;
      },
    },
    toObject: { virtuals: true },
  },
);

apiKeySchema.index({ revokedAt: 1, createdAt: -1 });
apiKeySchema.index({ prefix: 1 });
apiKeySchema.index({ createdBy: 1 });

export const ApiKey: Model<IApiKeyDocument> =
  (mongoose.models.ApiKey as Model<IApiKeyDocument> | undefined) ??
  model<IApiKeyDocument>('ApiKey', apiKeySchema);
