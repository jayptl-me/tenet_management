import { Schema, model, type Document, type Model } from 'mongoose';

export interface IMenuItemSubdoc {
  name: string;
  description?: string;
  category?: string;
}

export interface IDailyMenuDocument extends Document {
  id: string;
  date: string;
  meals: {
    breakfast: IMenuItemSubdoc[];
    lunch: IMenuItemSubdoc[];
    dinner: IMenuItemSubdoc[];
    snacks?: IMenuItemSubdoc[];
  };
  archivedAt: Date | null;
  archivedBy: Schema.Types.ObjectId | null;
  archiveReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const menuItemSchema = new Schema<IMenuItemSubdoc>(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    category: { type: String, trim: true },
  },
  { _id: false },
);

const dailyMenuSchema = new Schema<IDailyMenuDocument>(
  {
    date: {
      type: String,
      required: true,
      match: [/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'],
    },
    meals: {
      breakfast: { type: [menuItemSchema], default: [] },
      lunch: { type: [menuItemSchema], default: [] },
      dinner: { type: [menuItemSchema], default: [] },
      snacks: { type: [menuItemSchema], default: [] },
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

dailyMenuSchema.index(
  { date: 1 },
  {
    unique: true,
    name: 'active_daily_menu_date_unique',
    partialFilterExpression: { archivedAt: null },
  },
);

export const DailyMenu: Model<IDailyMenuDocument> = model<IDailyMenuDocument>(
  'DailyMenu',
  dailyMenuSchema,
);
