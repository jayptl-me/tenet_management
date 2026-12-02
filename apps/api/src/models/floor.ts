import { Schema, model, type Document, type Model } from 'mongoose';
import type { AmenityCount } from '@pg/types/floor';

export interface IFloorDocument extends Document {
  id: string;
  floorNumber: number;
  label: string;
  totalRooms: number;
  amenityCounts: AmenityCount[];
  /** @deprecated Use amenityCounts instead */
  amenities?: {
    washingMachines: number;
    fridges: number;
  };
  archivedAt: Date | null;
  archivedBy: Schema.Types.ObjectId | null;
  archiveReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const floorSchema = new Schema<IFloorDocument>(
  {
    floorNumber: {
      type: Number,
      required: [true, 'Floor number is required'],
      min: [0, 'Floor number cannot be negative'],
      validate: {
        validator: Number.isInteger,
        message: 'Floor number must be an integer',
      },
    },
    label: {
      type: String,
      required: [true, 'Floor label is required'],
      trim: true,
      maxlength: [50, 'Label cannot exceed 50 characters'],
    },
    totalRooms: {
      type: Number,
      required: [true, 'Total rooms is required'],
      min: [0, 'Total rooms cannot be negative'],
      max: [50, 'Cannot exceed 50 rooms per floor'],
    },
    amenityCounts: {
      type: [
        new Schema(
          {
            amenityKey: {
              type: String,
              required: [true, 'Amenity key is required'],
              validate: {
                validator: (v: string) => /^[a-z][a-z0-9_]*$/.test(v),
                message: 'Amenity key must be lowercase alphanumeric with underscores',
              },
            },
            count: {
              type: Number,
              default: 0,
              min: [0, 'Count cannot be negative'],
              max: [10, 'Count cannot exceed 10'],
            },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    /** @deprecated Use amenityCounts instead */
    amenities: {
      washingMachines: {
        type: Number,
        default: 0,
        min: 0,
        max: 5,
      },
      fridges: {
        type: Number,
        default: 0,
        min: 0,
        max: 5,
      },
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

floorSchema.index(
  { floorNumber: 1 },
  {
    unique: true,
    name: 'active_floor_number_unique',
    partialFilterExpression: { archivedAt: null },
  },
);
floorSchema.index({ 'amenityCounts.amenityKey': 1 });
floorSchema.index(
  { label: 1 },
  {
    unique: true,
    name: 'active_floor_label_unique',
    partialFilterExpression: { archivedAt: null },
  },
);

export const Floor: Model<IFloorDocument> = model<IFloorDocument>('Floor', floorSchema);
