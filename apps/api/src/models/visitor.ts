import { Schema, model, type Document, type Model } from 'mongoose';

export interface IVisitorDocument extends Document {
  id: string;
  tenantId: Schema.Types.ObjectId;
  visitorName: string;
  visitorPhone: string;
  purpose: string;
  expectedArrival: Date;
  actualArrival: Date | null;
  actualDeparture: Date | null;
  status: string;
  approvedBy: Schema.Types.ObjectId | null;
  isArchived?: boolean;
  archivedAt?: Date | null;
  archivedBy?: Schema.Types.ObjectId | null;
  archiveReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const visitorSchema = new Schema<IVisitorDocument>(
  {
    tenantId: {
      type: Schema.Types.ObjectId,
      ref: 'Tenant',
      required: [true, 'Tenant reference is required'],
    },
    visitorName: {
      type: String,
      required: [true, 'Visitor name is required'],
      trim: true,
      maxlength: [100, 'Name cannot exceed 100 characters'],
    },
    visitorPhone: {
      type: String,
      required: [true, 'Visitor phone is required'],
      match: [/^\+[1-9]\d{6,14}$/, 'Invalid phone number (must be E.164 format)'],
    },
    purpose: {
      type: String,
      required: [true, 'Purpose is required'],
      trim: true,
      maxlength: [200, 'Purpose cannot exceed 200 characters'],
    },
    expectedArrival: {
      type: Date,
      required: [true, 'Expected arrival is required'],
    },
    actualArrival: {
      type: Date,
      default: null,
    },
    actualDeparture: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: ['expected', 'arrived', 'departed', 'cancelled'],
      default: 'expected',
    },
    approvedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    isArchived: { type: Boolean, default: false },
    archivedAt: { type: Date, default: null },
    archivedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    archiveReason: { type: String, trim: true, maxlength: 500, default: '' },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform(_doc, ret: Record<string, unknown>) {
        ret.id = String(ret._id ?? '');
        // Alias model field names to frontend-friendly names
        ret.name = ret.visitorName;
        ret.phone = ret.visitorPhone;
        delete ret.visitorName;
        delete ret.visitorPhone;
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
    toObject: { virtuals: true },
  },
);

// toJSON transform already aliases visitorName -> name / visitorPhone -> phone
// for frontend compatibility
visitorSchema.index({ tenantId: 1, expectedArrival: -1 });
visitorSchema.index({ status: 1 });
visitorSchema.index({ expectedArrival: 1 });

visitorSchema.virtual('tenant', {
  ref: 'Tenant',
  localField: 'tenantId',
  foreignField: '_id',
  justOne: true,
});

export const Visitor: Model<IVisitorDocument> = model<IVisitorDocument>('Visitor', visitorSchema);
