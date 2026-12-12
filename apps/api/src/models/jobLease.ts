import mongoose, { Schema, model, type Model } from 'mongoose';

export type JobLeaseStatus = 'running' | 'completed' | 'failed';

export interface IJobLeaseDocument {
  _id: string;
  jobName: string;
  windowKey: string;
  ownerId: string;
  status: JobLeaseStatus;
  acquiredAt: Date;
  completedAt?: Date;
  expiresAt: Date;
}

const jobLeaseSchema = new Schema<IJobLeaseDocument>({
  _id: { type: String, required: true },
  jobName: { type: String, required: true, index: true },
  windowKey: { type: String, required: true },
  ownerId: { type: String, required: true },
  status: {
    type: String,
    enum: ['running', 'completed', 'failed'],
    required: true,
    default: 'running',
  },
  acquiredAt: { type: Date, required: true, default: () => new Date() },
  completedAt: { type: Date },
  expiresAt: { type: Date, required: true },
});

// Automatically expire stale leases if a worker crashes mid-run and clean up completed windows
jobLeaseSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const JobLease: Model<IJobLeaseDocument> =
  (mongoose.models.JobLease as Model<IJobLeaseDocument> | undefined) ??
  model<IJobLeaseDocument>('JobLease', jobLeaseSchema);
