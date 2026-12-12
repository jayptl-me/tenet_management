import { Schema, model, type Document, type Model } from 'mongoose';

export interface IEnquiryDocument extends Document {
  id: string;
  name: string;
  phone: string;
  email?: string;
  preferredSharing: string;
  message?: string;
  status: string;
  source: string;
  notes?: string;
  convertedTenantId?: Schema.Types.ObjectId | string;
  archivedAt: Date | null;
  archivedBy: Schema.Types.ObjectId | null;
  archiveReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const enquirySchema = new Schema<IEnquiryDocument>(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      maxlength: [100, 'Name cannot exceed 100 characters'],
    },
    phone: {
      type: String,
      required: [true, 'Phone is required'],
      match: [/^\+[1-9]\d{6,14}$/, 'Invalid phone number (must be E.164 format)'],
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
    },
    preferredSharing: {
      type: String,
      enum: ['2', '3', '4', 'single'],
      required: [true, 'Preferred sharing is required'],
    },
    message: {
      type: String,
      trim: true,
      maxlength: [1000, 'Message cannot exceed 1000 characters'],
      default: '',
    },
    status: {
      type: String,
      enum: ['new', 'contacted', 'converted', 'lost'],
      default: 'new',
    },
    source: {
      type: String,
      enum: ['landing_page', 'referral', 'walk_in', 'phone_call', 'other'],
      default: 'landing_page',
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [1000, 'Notes cannot exceed 1000 characters'],
      default: '',
    },
    convertedTenantId: {
      type: Schema.Types.ObjectId,
      ref: 'Tenant',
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
    timestamps: { createdAt: true, updatedAt: true },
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

enquirySchema.index({ status: 1 });
enquirySchema.index({ source: 1 });
enquirySchema.index({ createdAt: -1 });

export const Enquiry: Model<IEnquiryDocument> = model<IEnquiryDocument>('Enquiry', enquirySchema);
