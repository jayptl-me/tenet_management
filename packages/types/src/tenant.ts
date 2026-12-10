import { z } from 'zod';

export const GOV_ID_TYPES = ['aadhaar', 'passport', 'voter_id', 'driving_license'] as const;
export const govIdTypeSchema = z.enum(GOV_ID_TYPES);
export type GovIdType = z.infer<typeof govIdTypeSchema>;

export const BED_IDS = ['A', 'B', 'C', 'D'] as const;
export const bedIdSchema = z.enum(BED_IDS);
export type BedId = z.infer<typeof bedIdSchema>;

export const TENANT_GENDERS = ['male', 'female', 'other'] as const;
export const tenantGenderSchema = z.enum(TENANT_GENDERS);
export type TenantGender = z.infer<typeof tenantGenderSchema>;

export const OCCUPATION_CATEGORIES = ['salaried', 'student', 'business', 'other'] as const;
export const occupationCategorySchema = z.enum(OCCUPATION_CATEGORIES);
export type OccupationCategory = z.infer<typeof occupationCategorySchema>;

// ── Request Schemas ────────────────────────────────────

export const emergencyContactSchema = z.strictObject({
  name: z.string().trim().min(1).max(100),
  phone: z
    .string()
    .trim()
    .regex(/^\+91[6-9]\d{9}$/, 'Must be +91 format Indian mobile number'),
  relation: z.string().trim().min(1).max(50),
});

export const tenantPermanentAddressSchema = z.strictObject({
  street: z.string().trim().max(200).optional(),
  city: z.string().trim().max(100).optional(),
  district: z.string().trim().max(100).optional(),
  state: z.string().trim().max(100).optional(),
  pincode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Must be a 6-digit Indian PIN code')
    .optional()
    .or(z.literal('')),
  policeStation: z.string().trim().max(100).optional(),
});

export const localReferenceSchema = z.strictObject({
  name: z.string().trim().max(100).optional(),
  phone: z
    .string()
    .trim()
    .regex(/^\+91[6-9]\d{9}$/, 'Must be +91XXXXXXXXXX format')
    .optional()
    .or(z.literal('')),
  relation: z.string().trim().max(50).optional(),
  address: z.string().trim().max(250).optional(),
});

export const verificationProfileSchema = z.strictObject({
  fatherOrSpouseName: z.string().trim().max(100).optional(),
  dob: z.string().optional(),
  gender: tenantGenderSchema.optional(),
  bloodGroup: z.string().trim().max(10).optional(),
  identificationMark: z.string().trim().max(200).optional(),
  permanentAddress: tenantPermanentAddressSchema.optional(),
  occupation: z
    .strictObject({
      category: occupationCategorySchema.optional(),
      organizationName: z.string().trim().max(150).optional(),
      officeAddress: z.string().trim().max(250).optional(),
      idNumber: z.string().trim().max(100).optional(),
      contactPhone: z.string().trim().max(20).optional(),
    })
    .optional(),
  localReferences: z.array(localReferenceSchema).max(2).optional(),
  stayPurpose: z.string().trim().max(200).optional(),
});

export const createTenantSchema = z.strictObject({
  name: z.string().trim().min(2).max(100),
  email: z.string().email().max(255).toLowerCase().trim(),
  phone: z
    .string()
    .trim()
    .regex(/^\+91[6-9]\d{9}$/, 'Must be +91XXXXXXXXXX format'),
  roomId: z.string().min(1, 'Room ID is required'),
  bedId: z.string().min(1, 'Bed ID is required'),
  moveInDate: z.string().datetime('Must be ISO 8601 date string'),
  monthlyRent: z.number().min(1000).max(50000),
  depositPaid: z.number().min(0).optional(),
  emergencyContact: emergencyContactSchema.optional(),
  aadhaarUrl: z.string().url().optional(),
  photoUrl: z.string().url().optional(),
  enquiryId: z.string().optional(),
  verificationProfile: verificationProfileSchema.optional(),
});

export type ICreateTenantPayload = z.infer<typeof createTenantSchema>;

export const updateTenantSchema = z.strictObject({
  monthlyRent: z.number().min(1000).max(50000).optional(),
  depositPaid: z.number().min(0).optional(),
  bedId: bedIdSchema.optional(),
  roomId: z.string().min(1).optional(),
  moveInDate: z.string().optional(),
  emergencyContact: emergencyContactSchema.optional(),
  verificationProfile: verificationProfileSchema.optional(),
  user: z
    .strictObject({
      name: z.string().trim().min(2).max(100).optional(),
      email: z.string().email().max(255).toLowerCase().trim().optional(),
      phone: z
        .string()
        .trim()
        .regex(/^\+91[6-9]\d{9}$/, 'Must be +91XXXXXXXXXX format')
        .optional(),
    })
    .optional(),
});

export type IUpdateTenantPayload = z.infer<typeof updateTenantSchema>;

export const reinstateTenantSchema = z
  .object({
    roomId: z.string().min(1).optional(),
    bedId: bedIdSchema.optional(),
  })
  .optional()
  .default({});

export type IReinstateTenantPayload = z.infer<typeof reinstateTenantSchema>;

export const selfProfileUpdateSchema = z.strictObject({
  phone: z
    .string()
    .trim()
    .regex(/^\+91[6-9]\d{9}$/, 'Must be +91XXXXXXXXXX format')
    .optional(),
  emergencyContact: emergencyContactSchema.optional(),
});

export type ISelfProfileUpdatePayload = z.infer<typeof selfProfileUpdateSchema>;

// ── Populated / Preview Response Schemas ───────────────

export const populatedUserSchema = z.object({
  _id: z.string().optional(),
  id: z.string().optional(),
  name: z.string().optional(),
  email: z.string().optional(),
  phone: z.string().optional(),
});

export type PopulatedUser = z.infer<typeof populatedUserSchema>;

export const populatedFloorRefSchema = z.object({
  _id: z.string().optional(),
  id: z.string().optional(),
  label: z.string().optional(),
  floorNumber: z.number().optional(),
});

export type PopulatedFloorRef = z.infer<typeof populatedFloorRefSchema>;

export const populatedRoomSchema = z.object({
  _id: z.string().optional(),
  id: z.string().optional(),
  roomNumber: z.string().optional(),
  floorId: z.union([z.string(), populatedFloorRefSchema]).nullable().optional(),
  floor: populatedFloorRefSchema.nullable().optional(),
});

export type PopulatedRoom = z.infer<typeof populatedRoomSchema>;

export const populatedTenantRefSchema = z.object({
  _id: z.string().optional(),
  id: z.string().optional(),
  bedId: z.string().nullable().optional(),
  userId: populatedUserSchema.nullable().optional(),
  user: populatedUserSchema.nullable().optional(),
  roomId: populatedRoomSchema.nullable().optional(),
  room: populatedRoomSchema.nullable().optional(),
});

export type PopulatedTenantRef = z.infer<typeof populatedTenantRefSchema>;

export const tenantPreviewSchema = z.object({
  name: z.string(),
  phone: z.string().optional(),
  roomNumber: z.string().optional(),
  bedId: z.string().optional(),
  floorLabel: z.string().optional(),
  isActive: z.boolean().optional(),
});

export type TenantPreview = z.infer<typeof tenantPreviewSchema>;

export const tenantListRowSchema = z.object({
  _id: z.string(),
  id: z.string().optional(),
  user: z
    .object({
      _id: z.string().optional(),
      name: z.string(),
      email: z.string(),
      phone: z.string(),
    })
    .nullable()
    .optional(),
  room: z
    .object({
      roomNumber: z.string(),
      floor: populatedFloorRefSchema.nullable().optional(),
    })
    .nullable()
    .optional(),
  bedId: z.string(),
  monthlyRent: z.number(),
  depositPaid: z.number(),
  isActive: z.boolean(),
  moveInDate: z.string(),
  documents: z
    .object({
      aadhaarUrl: z.string().optional(),
      photoUrl: z.string().optional(),
      isVerified: z.boolean().optional(),
    })
    .optional(),
});

export type TenantListRow = z.infer<typeof tenantListRowSchema>;

export const tenantsListResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(tenantListRowSchema),
  meta: z.object({
    total: z.number(),
    page: z.number(),
    limit: z.number(),
    totalPages: z.number(),
  }),
});

export type TenantsListResponse = z.infer<typeof tenantsListResponseSchema>;

export interface ITenantDocuments {
  idType?: GovIdType;
  idNumberMasked?: string;
  idUrl?: string;
  idPublicId?: string;
  photoUrl?: string;
  photoPublicId?: string;
  isVerified?: boolean;
  verifiedAt?: string;
  consentGiven?: boolean;
  consentTimestamp?: string;
  // Backward compatibility fields
  aadhaarUrl?: string;
  aadhaarPublicId?: string;
}

export interface IEmergencyContact {
  name?: string;
  phone?: string;
  relation?: string;
}

export interface ILocalReference {
  name?: string;
  phone?: string;
  address?: string;
  relation?: string;
}

export interface IVerificationProfile {
  fatherOrSpouseName?: string;
  dob?: string;
  gender?: TenantGender;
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
    category?: OccupationCategory;
    organizationName?: string;
    officeAddress?: string;
    idNumber?: string;
    contactPhone?: string;
  };
  localReferences?: ILocalReference[];
  stayPurpose?: string;
}

export interface ITenant {
  id: string;
  userId: string;
  roomId: string;
  bedId: string;
  moveInDate: string;
  moveOutDate: string | null;
  depositPaid: number;
  monthlyRent: number;
  isActive: boolean;
  documents: ITenantDocuments;
  emergencyContact: IEmergencyContact;
  verificationProfile?: IVerificationProfile;
  createdAt: string;
  updatedAt: string;
}

export interface ITenantCreate {
  name: string;
  email: string;
  phone: string;
  roomId: string;
  bedId: string;
  moveInDate: string;
  depositPaid: number;
  monthlyRent: number;
  documents?: ITenantDocuments;
  emergencyContact?: IEmergencyContact;
  verificationProfile?: IVerificationProfile;
}

export interface ITenantTransfer {
  tenantId: string;
  newRoomId: string;
  newBedId: string;
  effectiveDate: string;
  reason?: string;
}

export interface ITenantCreateResponse extends ITenant {
  temporaryPassword?: string;
}
