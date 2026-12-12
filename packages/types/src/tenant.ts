import type { IdentityDocType } from './regional';

export type GovIdType = IdentityDocType;

export interface ITenantDocuments {
  idType?: GovIdType;
  idNumberMasked?: string;
  idUrl?: string;
  idPublicId?: string;
  /**
   * A short-lived signed link for a private photo, or absent for a legacy public
   * photo (which is never served). Check `photoAvailable` for "does a photo exist".
   */
  photoUrl?: string;
  photoPublicId?: string;
  /** The photo is stored in private authenticated storage. */
  photoPrivate?: boolean;
  /** Image format of the private photo, for signing (`jpg`, `png`, `webp`). */
  photoFormat?: string;
  /** A photo exists (private or legacy public). Present on API responses. */
  photoAvailable?: boolean;
  /** The stored photo is a legacy public asset and must be uploaded again. */
  photoReuploadRequired?: boolean;
  /** A private identity document exists and can be served by signed link. Present on API responses. */
  idAvailable?: boolean;
  /** The stored identity document is a legacy public asset and must be uploaded again. */
  idReuploadRequired?: boolean;
  isVerified?: boolean;
  verifiedAt?: string;
  consentGiven?: boolean;
  consentTimestamp?: string;
  /** Version of the identity-verification notice this consent names. */
  consentVersion?: string;
  consentRecordedBy?: string;
  consentRecordedVia?: 'resident' | 'office';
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
