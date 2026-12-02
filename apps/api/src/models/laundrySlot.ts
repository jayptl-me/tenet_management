import { Schema, model, type Document, type Model } from 'mongoose';

export interface ILaundrySlotDocument extends Document {
  id: string;
  tenantId: Schema.Types.ObjectId;
  slotDate: string;
  slotTime: string;
  items?: number;
  status: string;
  notes?: string;
  archivedAt: Date | null;
  archivedBy: Schema.Types.ObjectId | null;
  archiveReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const laundrySlotSchema = new Schema<ILaundrySlotDocument>(
  {
    tenantId: {
      type: Schema.Types.ObjectId,
      ref: 'Tenant',
      required: [true, 'Tenant reference is required'],
    },
    slotDate: {
      type: String,
      required: [true, 'Slot date is required'],
      match: [/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'],
    },
    slotTime: {
      type: String,
      required: [true, 'Slot time is required'],
    },
    items: {
      type: Number,
      min: 1,
      default: 1,
    },
    status: {
      type: String,
      enum: ['booked', 'confirmed', 'completed', 'cancelled'],
      default: 'booked',
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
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

laundrySlotSchema.index(
  { tenantId: 1, slotDate: 1, slotTime: 1 },
  {
    unique: true,
    name: 'active_tenant_laundry_slot_unique',
    partialFilterExpression: { archivedAt: null },
  },
);
laundrySlotSchema.index({ slotDate: 1, status: 1 });

// Virtual: populate tenant -> user + room for display
laundrySlotSchema.virtual('tenant', {
  ref: 'Tenant',
  localField: 'tenantId',
  foreignField: '_id',
  justOne: true,
});

export const LaundrySlot: Model<ILaundrySlotDocument> = model<ILaundrySlotDocument>(
  'LaundrySlot',
  laundrySlotSchema,
);
