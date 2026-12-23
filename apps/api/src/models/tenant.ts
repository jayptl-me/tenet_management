import { Schema, model, type Document, type Model } from 'mongoose';
import { standardToJson } from './toJsonTransform.js';
import { ALL_IDENTITY_DOC_TYPES, type IdentityDocType } from '@pg/types';

export interface ITenantDocument extends Document {
  id: string;
  userId: Schema.Types.ObjectId;
  roomId: Schema.Types.ObjectId;
  bedId: string;
  moveInDate: Date;
  moveOutDate: Date | null;
  depositPaid: number;
  monthlyRent: number;
  isActive: boolean;
  archivedAt?: Date | null;
  archivedBy?: Schema.Types.ObjectId | null;
  archiveReason?: string;
  documents: {
    idType?: IdentityDocType;
    idNumberMasked?: string;
    idUrl?: string;
    idPublicId?: string;
    photoUrl?: string;
    photoPublicId?: string;
    photoPrivate?: boolean;
    photoFormat?: string;
    isVerified?: boolean;
    verifiedAt?: Date;
    consentGiven?: boolean;
    consentTimestamp?: Date;
    consentVersion?: string;
    consentRecordedBy?: string;
    consentRecordedVia?: 'resident' | 'office';
    consentHistory?: Array<{
      version?: string;
      timestamp?: Date;
      recordedBy?: string;
      recordedVia?: 'resident' | 'office';
    }>;
    // Backward compatibility fields
    aadhaarUrl?: string;
    aadhaarPublicId?: string;
  };
  privacy?: {
    guardianLeaveSharing?: 'hidden' | 'dates_status' | 'full';
    guardianDuesSharing?: 'hidden' | 'summary' | 'full';
    guardianAttendanceSharing?: 'hidden' | 'dates_status' | 'full';
    legacySharingReviewNeeded?: boolean;
  };
  attendanceLocationConsent?: {
    version?: string;
    givenAt?: Date;
  };
  emergencyContact: {
    name?: string;
    phone?: string;
    relation?: string;
  };
  verificationProfile?: {
    fatherOrSpouseName?: string;
    dob?: Date;
    gender?: 'male' | 'female' | 'other';
    bloodGroup?: string;
    identificationMark?: string;
    permanentAddress?: {
      street?: string;
      city?: string;
      district?: string;
      state?: string;
      pincode?: string;
      policeStation?: string;
    };
    occupation?: {
      category?: 'salaried' | 'student' | 'business' | 'other';
      organizationName?: string;
      officeAddress?: string;
      idNumber?: string;
      contactPhone?: string;
    };
    localReferences?: Array<{
      name?: string;
      phone?: string;
      address?: string;
      relation?: string;
    }>;
    stayPurpose?: string;
  };
  createdAt: Date;
  updatedAt: Date;
}

const tenantSchema = new Schema<ITenantDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User reference is required'],
      unique: true,
    },
    roomId: {
      type: Schema.Types.ObjectId,
      ref: 'Room',
      required: [true, 'Room reference is required'],
    },
    bedId: {
      type: String,
      required: [true, 'Bed ID is required'],
      enum: ['A', 'B', 'C', 'D'],
    },
    moveInDate: {
      type: Date,
      required: [true, 'Move-in date is required'],
    },
    moveOutDate: {
      type: Date,
      default: null,
    },
    depositPaid: {
      type: Number,
      default: 0,
      min: [0, 'Deposit cannot be negative'],
    },
    monthlyRent: {
      type: Number,
      required: [true, 'Monthly rent is required'],
      min: [1000, 'Minimum monthly rent is 1,000'],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    archivedAt: { type: Date, default: null },
    archivedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    archiveReason: { type: String, trim: true, maxlength: 500, default: '' },
    documents: {
      idType: {
        type: String,
        enum: [...ALL_IDENTITY_DOC_TYPES],
      },
      idNumberMasked: { type: String, trim: true },
      idUrl: { type: String },
      idPublicId: { type: String },
      photoUrl: { type: String },
      photoPublicId: { type: String },
      photoPrivate: { type: Boolean },
      photoFormat: { type: String, trim: true, maxlength: 16 },
      isVerified: { type: Boolean, default: false },
      verifiedAt: { type: Date },
      consentGiven: { type: Boolean, default: false },
      consentTimestamp: { type: Date },
      consentVersion: { type: String, trim: true, maxlength: 40 },
      consentRecordedBy: { type: String, trim: true, maxlength: 64 },
      consentRecordedVia: { type: String, enum: ['resident', 'office'] },
      consentHistory: {
        type: [
          {
            _id: false,
            version: { type: String, trim: true, maxlength: 40 },
            timestamp: { type: Date },
            recordedBy: { type: String, trim: true, maxlength: 64 },
            recordedVia: { type: String, enum: ['resident', 'office'] },
          },
        ],
        default: [],
      },
      // Backward compatibility fields
      aadhaarUrl: { type: String },
      aadhaarPublicId: { type: String },
    },
    attendanceLocationConsent: {
      version: { type: String, trim: true, maxlength: 40 },
      givenAt: { type: Date },
    },
    privacy: {
      guardianLeaveSharing: {
        type: String,
        enum: ['hidden', 'dates_status', 'full'],
        default: 'hidden',
      },
      guardianDuesSharing: {
        type: String,
        enum: ['hidden', 'summary', 'full'],
        default: 'hidden',
      },
      guardianAttendanceSharing: {
        type: String,
        enum: ['hidden', 'dates_status', 'full'],
        default: 'hidden',
      },
      legacySharingReviewNeeded: {
        type: Boolean,
        default: false,
      },
    },
    emergencyContact: {
      name: { type: String, trim: true },
      phone: {
        type: String,
        match: [/^\+[1-9]\d{6,14}$/, 'Invalid phone number (must be E.164 format)'],
      },
      relation: { type: String, trim: true },
    },
    verificationProfile: {
      fatherOrSpouseName: { type: String, trim: true },
      dob: { type: Date },
      gender: {
        type: String,
        enum: ['male', 'female', 'other'],
      },
      bloodGroup: { type: String, trim: true },
      identificationMark: { type: String, trim: true },
      permanentAddress: {
        street: { type: String, trim: true },
        city: { type: String, trim: true },
        district: { type: String, trim: true },
        state: { type: String, trim: true },
        pincode: { type: String, trim: true },
        policeStation: { type: String, trim: true },
      },
      occupation: {
        category: {
          type: String,
          enum: ['salaried', 'student', 'business', 'other'],
        },
        organizationName: { type: String, trim: true },
        officeAddress: { type: String, trim: true },
        idNumber: { type: String, trim: true },
        contactPhone: { type: String, trim: true },
      },
      localReferences: [
        {
          name: { type: String, trim: true },
          phone: { type: String, trim: true },
          address: { type: String, trim: true },
          relation: { type: String, trim: true },
        },
      ],
      stayPurpose: { type: String, trim: true },
    },
  },
  {
    timestamps: true,
    toJSON: standardToJson,
    toObject: { virtuals: true },
  },
);

// ── Indexes ─────────────────────────────────────────────
tenantSchema.index({ roomId: 1 });
tenantSchema.index({ bedId: 1 });
tenantSchema.index({ isActive: 1 });
tenantSchema.index({ moveInDate: -1 });
// P1-T1: at most one active tenant per room+bed (historical inactive rows may share)
tenantSchema.index(
  { roomId: 1, bedId: 1 },
  {
    unique: true,
    partialFilterExpression: { isActive: true },
  },
);

// ── Virtuals ────────────────────────────────────────────
tenantSchema.virtual('user', {
  ref: 'User',
  localField: 'userId',
  foreignField: '_id',
  justOne: true,
});

tenantSchema.virtual('room', {
  ref: 'Room',
  localField: 'roomId',
  foreignField: '_id',
  justOne: true,
});

export const Tenant: Model<ITenantDocument> = model<ITenantDocument>('Tenant', tenantSchema);
