import { Schema, model, type Document, type Model } from 'mongoose';
import { standardToJson } from './toJsonTransform.js';

export interface IComplaintDocument extends Document {
  id: string;
  tenantId: Schema.Types.ObjectId;
  roomId: Schema.Types.ObjectId;
  category: string;
  title: string;
  description: string;
  photos: string[];
  priority: string;
  status: string;
  adminNotes?: string;
  resolvedAt: Date | null;
  archivedAt: Date | null;
  archivedBy: Schema.Types.ObjectId | null;
  archiveReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const complaintSchema = new Schema<IComplaintDocument>(
  {
    tenantId: {
      type: Schema.Types.ObjectId,
      ref: 'Tenant',
      required: [true, 'Tenant reference is required'],
    },
    roomId: {
      type: Schema.Types.ObjectId,
      ref: 'Room',
      required: [true, 'Room reference is required'],
    },
    category: {
      type: String,
      enum: [
        'wifi',
        'water',
        'geyser',
        'electricity',
        'food_quality',
        'cleaning_room',
        'cleaning_washroom',
        'washing_machine',
        'fridge',
        'lights',
        'noise',
        'other',
      ],
      required: [true, 'Category is required'],
    },
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      minlength: [5, 'Title must be at least 5 characters'],
      maxlength: [200, 'Title cannot exceed 200 characters'],
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
      maxlength: [2000, 'Description cannot exceed 2000 characters'],
    },
    photos: [{ type: String }],
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'urgent'],
      default: 'medium',
    },
    status: {
      type: String,
      enum: ['open', 'in_progress', 'resolved', 'dismissed'],
      default: 'open',
    },
    adminNotes: {
      type: String,
      trim: true,
      default: '',
    },
    resolvedAt: {
      type: Date,
      default: null,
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
    archiveReason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
  },
  {
    timestamps: true,
    toJSON: standardToJson,
    toObject: { virtuals: true },
  },
);

complaintSchema.index({ roomId: 1 });
complaintSchema.index({ status: 1 });
complaintSchema.index({ category: 1 });
complaintSchema.index({ priority: 1 });
complaintSchema.index({ status: 1, priority: 1 });
complaintSchema.index({ archivedAt: 1, createdAt: -1 });
complaintSchema.index({ archivedAt: 1, status: 1, createdAt: -1 });
complaintSchema.index({ archivedAt: 1, category: 1 });
complaintSchema.index({ tenantId: 1, archivedAt: 1, createdAt: -1 });

complaintSchema.virtual('tenant', {
  ref: 'Tenant',
  localField: 'tenantId',
  foreignField: '_id',
  justOne: true,
});

complaintSchema.virtual('room', {
  ref: 'Room',
  localField: 'roomId',
  foreignField: '_id',
  justOne: true,
});

export const Complaint: Model<IComplaintDocument> = model<IComplaintDocument>(
  'Complaint',
  complaintSchema,
);
