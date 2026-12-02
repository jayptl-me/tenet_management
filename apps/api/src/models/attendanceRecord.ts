import { Schema, model, type Document, type Model } from 'mongoose';

export interface IAttendanceRecordDocument extends Document {
  id: string;
  tenantId: Schema.Types.ObjectId;
  date: string;
  checkIn: Date | null;
  checkOut: Date | null;
  status: string;
  method: string;
  recordedBy: Schema.Types.ObjectId | null;
  verificationStatus: 'not_required' | 'pending_review' | 'verified' | 'rejected';
  verifiedBy: Schema.Types.ObjectId | null;
  verifiedAt: Date | null;
  verificationNotes?: string;
  isArchived?: boolean;
  archivedAt?: Date | null;
  archivedBy?: Schema.Types.ObjectId | null;
  archiveReason?: string;
  locationProof?: {
    distanceMeters?: number;
    accuracyMeters?: number;
    insideGeofence?: boolean;
    isMocked?: boolean;
    capturedAt?: Date;
  };
  checkOutLocationProof?: {
    distanceMeters?: number;
    accuracyMeters?: number;
    insideGeofence?: boolean;
    isMocked?: boolean;
    capturedAt?: Date;
  };
  sessions?: Array<{
    checkIn: Date;
    checkOut?: Date | null;
    method?: string;
    locationProof?: Record<string, unknown>;
    checkOutLocationProof?: Record<string, unknown>;
  }>;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const attendanceRecordSchema = new Schema<IAttendanceRecordDocument>(
  {
    tenantId: {
      type: Schema.Types.ObjectId,
      ref: 'Tenant',
      required: [true, 'Tenant reference is required'],
    },
    date: {
      type: String,
      required: [true, 'Date is required'],
      match: [/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'],
    },
    checkIn: {
      type: Date,
      default: null,
    },
    checkOut: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: ['present', 'absent', 'on_leave', 'not_returned'],
      required: [true, 'Status is required'],
    },
    method: {
      type: String,
      enum: ['manual', 'qr', 'app'],
      required: [true, 'Method is required'],
    },
    recordedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    verificationStatus: {
      type: String,
      enum: ['not_required', 'pending_review', 'verified', 'rejected'],
      default: 'not_required',
    },
    verifiedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
    verificationNotes: {
      type: String,
      trim: true,
      maxlength: [500, 'Verification notes cannot exceed 500 characters'],
      default: '',
    },
    isArchived: { type: Boolean, default: false },
    archivedAt: { type: Date, default: null },
    archivedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    archiveReason: { type: String, trim: true, maxlength: 500, default: '' },
    locationProof: {
      distanceMeters: { type: Number, min: 0 },
      accuracyMeters: { type: Number, min: 0 },
      insideGeofence: { type: Boolean },
      isMocked: { type: Boolean },
      capturedAt: { type: Date },
    },
    checkOutLocationProof: {
      distanceMeters: { type: Number, min: 0 },
      accuracyMeters: { type: Number, min: 0 },
      insideGeofence: { type: Boolean },
      isMocked: { type: Boolean },
      capturedAt: { type: Date },
    },
    sessions: {
      type: [
        {
          checkIn: { type: Date, required: true },
          checkOut: { type: Date, default: null },
          method: { type: String },
          locationProof: { type: Schema.Types.Mixed },
          checkOutLocationProof: { type: Schema.Types.Mixed },
        },
      ],
      default: [],
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [500, 'Notes cannot exceed 500 characters'],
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

attendanceRecordSchema.index({ tenantId: 1, date: 1 }, { unique: true });
attendanceRecordSchema.index({ date: 1, status: 1 });
attendanceRecordSchema.index({ verificationStatus: 1, date: -1 });

export const AttendanceRecord: Model<IAttendanceRecordDocument> = model<IAttendanceRecordDocument>(
  'AttendanceRecord',
  attendanceRecordSchema,
);
