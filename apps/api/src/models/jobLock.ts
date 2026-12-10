import mongoose, { Schema, type Document } from 'mongoose';

export type JobLockStatus = 'running' | 'completed' | 'failed';

export interface IJobLockDocument extends Document {
  jobName: string;
  windowKey: string;
  lockedBy: string;
  lockedUntil: Date;
  status: JobLockStatus;
  lastResult: Record<string, unknown> | null;
  createdAt: Date;
  updatedAt: Date;
}

const jobLockSchema = new Schema<IJobLockDocument>(
  {
    jobName: {
      type: String,
      required: true,
      trim: true,
    },
    windowKey: {
      type: String,
      required: true,
      trim: true,
    },
    lockedBy: {
      type: String,
      required: true,
      trim: true,
    },
    lockedUntil: {
      type: Date,
      required: true,
    },
    status: {
      type: String,
      enum: ['running', 'completed', 'failed'],
      required: true,
      default: 'running',
    },
    lastResult: {
      type: Schema.Types.Mixed,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

jobLockSchema.index({ jobName: 1, windowKey: 1 }, { unique: true });
jobLockSchema.index({ lockedUntil: 1 }, { expireAfterSeconds: 0 });

export const JobLock = mongoose.model<IJobLockDocument>('JobLock', jobLockSchema);
