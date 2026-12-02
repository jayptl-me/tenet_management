import { Schema, model, type Document, type Model } from 'mongoose';

export interface INoticePostDocument extends Document {
  id: string;
  title: string;
  content: string;
  pinned: boolean;
  authorId: Schema.Types.ObjectId;
  targetType: string;
  targetIds: string[];
  archivedAt: Date | null;
  archivedBy: Schema.Types.ObjectId | null;
  archiveReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const noticePostSchema = new Schema<INoticePostDocument>(
  {
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      minlength: [5, 'Title must be at least 5 characters'],
      maxlength: [200, 'Title cannot exceed 200 characters'],
    },
    content: {
      type: String,
      required: [true, 'Content is required'],
      trim: true,
      minlength: [10, 'Content must be at least 10 characters'],
      maxlength: [5000, 'Content cannot exceed 5000 characters'],
    },
    pinned: {
      type: Boolean,
      default: false,
    },
    authorId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Author is required'],
    },
    targetType: {
      type: String,
      // `individual` targets user IDs; `room`/`floor` target those entity IDs
      enum: ['all', 'floor', 'room', 'individual'],
      default: 'all',
    },
    targetIds: {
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

noticePostSchema.index({ pinned: -1, createdAt: -1 });
noticePostSchema.index({ targetType: 1 });

noticePostSchema.virtual('author', {
  ref: 'User',
  localField: 'authorId',
  foreignField: '_id',
  justOne: true,
});

export const NoticePost: Model<INoticePostDocument> = model<INoticePostDocument>(
  'NoticePost',
  noticePostSchema,
);
