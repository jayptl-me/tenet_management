import { Schema, model, type Document, type Model } from 'mongoose';

export interface IMealFeedbackDocument extends Document {
  id: string;
  tenantId: Schema.Types.ObjectId;
  date: string;
  mealType: string;
  rating: number;
  status: string;
  comment?: string;
  categories: string[];
  archivedAt: Date | null;
  archivedBy: Schema.Types.ObjectId | null;
  archiveReason?: string;
  createdAt: Date;
}

const mealFeedbackSchema = new Schema<IMealFeedbackDocument>(
  {
    tenantId: {
      type: Schema.Types.ObjectId,
      ref: 'Tenant',
      required: [true, 'Tenant reference is required'],
    },
    date: {
      type: String,
      required: [true, 'Date is required'],
      match: [/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD format'],
    },
    mealType: {
      type: String,
      enum: ['breakfast', 'lunch', 'dinner'],
      required: [true, 'Meal type is required'],
    },
    rating: {
      type: Number,
      required: [true, 'Rating is required'],
      min: [1, 'Rating must be at least 1'],
      max: [5, 'Rating cannot exceed 5'],
    },
    status: {
      type: String,
      enum: ['submitted', 'acknowledged', 'actioned'],
      default: 'submitted',
    },
    comment: {
      type: String,
      trim: true,
      maxlength: [500, 'Comment cannot exceed 500 characters'],
      default: '',
    },
    categories: {
      type: [String],
      default: [],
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
    timestamps: { createdAt: true, updatedAt: false },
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

mealFeedbackSchema.index(
  { tenantId: 1, date: 1, mealType: 1 },
  {
    unique: true,
    name: 'active_tenant_meal_feedback_unique',
    partialFilterExpression: { archivedAt: null },
  },
);

// Virtual: populate tenant -> user + room for frontend display
mealFeedbackSchema.virtual('tenant', {
  ref: 'Tenant',
  localField: 'tenantId',
  foreignField: '_id',
  justOne: true,
});

export const MealFeedback: Model<IMealFeedbackDocument> = model<IMealFeedbackDocument>(
  'MealFeedback',
  mealFeedbackSchema,
);
