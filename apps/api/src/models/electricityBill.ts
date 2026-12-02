import { Schema, model, type Document, type Model } from 'mongoose';

export interface IRoomReadingSubdoc {
  roomId: Schema.Types.ObjectId;
  previousReading: number;
  currentReading: number;
  unitsConsumed: number;
  ratePerUnit: number;
  amount: number;
}

export interface IElectricityBillDocument extends Document {
  id: string;
  month: string;
  totalBillAmount: number;
  computedRoomTotal: number;
  variance: number;
  varianceReason: string;
  billImageUrl?: string | null;
  /** Cloudinary public id for the uploaded bill image (null when URL-only). */
  billImagePublicId?: string | null;
  previousBillImages?: Array<{
    url: string;
    publicId?: string | null;
    archivedAt: Date;
    archiveReason: string;
  }>;
  roomEntries: IRoomReadingSubdoc[];
  status: 'draft' | 'finalized' | 'distributed' | 'voided';
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const roomReadingSchema = new Schema<IRoomReadingSubdoc>(
  {
    roomId: {
      type: Schema.Types.ObjectId,
      ref: 'Room',
      required: [true, 'Room reference is required'],
    },
    previousReading: {
      type: Number,
      required: [true, 'Previous reading is required'],
      min: [0, 'Reading cannot be negative'],
    },
    currentReading: {
      type: Number,
      required: [true, 'Current reading is required'],
      min: [0, 'Reading cannot be negative'],
    },
    unitsConsumed: {
      type: Number,
      required: [true, 'Units consumed is required'],
      min: [0, 'Units cannot be negative'],
    },
    ratePerUnit: {
      type: Number,
      required: [true, 'Rate per unit is required'],
      min: [0, 'Rate cannot be negative'],
    },
    amount: {
      type: Number,
      required: [true, 'Amount is required'],
      min: [0, 'Amount cannot be negative'],
    },
  },
  { _id: false },
);

const electricityBillSchema = new Schema<IElectricityBillDocument>(
  {
    month: {
      type: String,
      required: [true, 'Month is required'],
      unique: true,
      match: [/^\d{4}-(0[1-9]|1[0-2])$/, 'Month must be YYYY-MM format'],
    },
    totalBillAmount: {
      type: Number,
      required: [true, 'Total bill amount is required'],
      min: [0, 'Total bill amount cannot be negative'],
    },
    computedRoomTotal: {
      type: Number,
      default: 0,
      min: [0, 'Computed room total cannot be negative'],
    },
    variance: {
      type: Number,
      default: 0,
    },
    varianceReason: {
      type: String,
      trim: true,
      maxlength: [500, 'Variance reason cannot exceed 500 characters'],
      default: '',
    },
    billImageUrl: {
      type: String,
      default: null,
    },
    billImagePublicId: {
      type: String,
      default: null,
    },
    previousBillImages: {
      type: [
        {
          url: { type: String, required: true },
          publicId: { type: String, default: null },
          archivedAt: { type: Date, required: true },
          archiveReason: { type: String, trim: true, maxlength: 500, default: '' },
        },
      ],
      default: [],
    },
    roomEntries: {
      type: [roomReadingSchema],
      validate: {
        validator(entries: IRoomReadingSubdoc[]) {
          return entries.length > 0;
        },
        message: 'Must have at least one room entry',
      },
    },
    status: {
      type: String,
      enum: ['draft', 'finalized', 'distributed', 'voided'],
      default: 'draft',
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

// ── Pre-save: derive unitsConsumed and amount ──────────
electricityBillSchema.pre('save', function (this: IElectricityBillDocument) {
  let roomTotal = 0;
  for (const entry of this.roomEntries) {
    entry.unitsConsumed = Math.max(0, entry.currentReading - entry.previousReading);
    entry.amount = Math.round(entry.unitsConsumed * entry.ratePerUnit * 100) / 100;
    roomTotal += entry.amount;
  }
  roomTotal = Math.round(roomTotal * 100) / 100;
  this.computedRoomTotal = roomTotal;
  this.variance = Math.round(((this.totalBillAmount ?? 0) - roomTotal) * 100) / 100;
});

electricityBillSchema.index({ status: 1 }, { background: true });
electricityBillSchema.index({ 'roomEntries.roomId': 1 }, { background: true });

export const ElectricityBill: Model<IElectricityBillDocument> = model<IElectricityBillDocument>(
  'ElectricityBill',
  electricityBillSchema,
);
