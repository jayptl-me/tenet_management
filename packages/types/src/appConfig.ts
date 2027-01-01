import type { IAddress, ISocialLinks } from './common';
import type { IBrandTokens } from './tokens';
import type { IPaymentRailConfig, IRegionalProfile } from './regional';

// ── Amenity Definition ─────────────────────────────────
export type AmenityCategory = 'essential' | 'appliance' | 'furnishing' | 'other';

export interface AmenityDefinition {
  key: string; // unique: "wifi", "fan", "bedsheet", "washing_machine"
  label: string; // display: "WiFi", "Fan", "Bedsheet"
  icon: string; // lucide-react icon name: "wifi", "fan", "bed-single"
  category: AmenityCategory;
  showAsStatusLabel: boolean; // quick-view dot on room list
  isPerFloor: boolean; // true = one status per floor, false = per room
  isArchived?: boolean; // archived definitions stay resolvable on existing rows but hidden from new assignments
  maxPerFloor?: number; // e.g. 2 for washing machines
  applicableComplaintCategories?: string[]; // maps to Complaint.category
}

export type ThemePreset = 'clay' | 'brutalist' | 'neumorphic' | 'soft-ui' | 'saas' | 'custom';

export type ThemeMode = 'light' | 'dark';

export interface ThemeSettings {
  preset: ThemePreset;
  mode: ThemeMode;
  brandColor?: string;
  customTokens?: Record<string, string>;
  fonts?: {
    display?: string;
    body?: string;
    mono?: string;
  };
}

export interface ITestimonial {
  name: string;
  occupation?: string;
  rating: number;
  quote: string;
}

export interface IAttendanceGeofence {
  latitude?: number;
  longitude?: number;
  radiusMeters?: number;
  maxAccuracyMeters?: number;
}

export interface IFeatureFlags {
  attendanceEnabled: boolean;
  laundryEnabled: boolean;
  messEnabled: boolean;
  messFeedbackEnabled: boolean;
  visitorManagementEnabled: boolean;
  guardianPortalEnabled: boolean;
  noticeBoardEnabled: boolean;
  emergencyAlertsEnabled: boolean;
}

export interface IAppConfig {
  id: string;
  pgName: string;
  tagline?: string;
  logoUrl?: string;
  heroImageUrl?: string;
  address: IAddress;
  phone: string;
  email: string;
  upiId?: string;
  upiPayeeName?: string;
  socialLinks?: ISocialLinks;
  googleMapsEmbedUrl?: string;
  amenities: string[];
  amenityDefinitions: AmenityDefinition[];
  roomPricing: {
    sharing2: number;
    sharing3: number;
    sharing4: number;
  };
  primaryColor: string;
  primaryColorLight?: string;
  primaryColorDark?: string;
  landingHeroHeadline?: string;
  landingHeroSubline?: string;
  testimonials: ITestimonial[];
  gstNumber?: string;
  panNumber?: string;
  termsAndConditions?: string;
  attendanceGeofence?: IAttendanceGeofence;
  features: IFeatureFlags;
  theme?: ThemeSettings;
  brandTokens?: IBrandTokens;
  regional?: IRegionalProfile;
  paymentRail?: IPaymentRailConfig;
  createdAt: string;
  updatedAt: string;
}

export interface IAppConfigPublic {
  pgName: string;
  /** True when the server runs in demo mode: demo-only phones, no outbound messages. */
  demoMode?: boolean;
  tagline?: string;
  logoUrl?: string;
  heroImageUrl?: string;
  address: IAddress;
  phone: string;
  email: string;
  socialLinks?: ISocialLinks;
  googleMapsEmbedUrl?: string;
  amenities: string[];
  roomPricing: {
    sharing2: number;
    sharing3: number;
    sharing4: number;
  };
  primaryColor: string;
  primaryColorLight?: string;
  primaryColorDark?: string;
  landingHeroHeadline?: string;
  landingHeroSubline?: string;
  testimonials: ITestimonial[];
  attendanceGeofence?: IAttendanceGeofence;
  features: IFeatureFlags;
  theme?: ThemeSettings;
  brandTokens?: IBrandTokens;
  regional?: IRegionalProfile;
  paymentRail?: Pick<IPaymentRailConfig, 'type' | 'upiEnabled'>;
}

export interface IAppConfigUpdate {
  pgName?: string;
  tagline?: string;
  logoUrl?: string;
  heroImageUrl?: string;
  address?: IAddress;
  phone?: string;
  email?: string;
  upiId?: string;
  upiPayeeName?: string;
  socialLinks?: ISocialLinks;
  googleMapsEmbedUrl?: string;
  amenities?: string[];
  roomPricing?: {
    sharing2?: number;
    sharing3?: number;
    sharing4?: number;
  };
  primaryColor?: string;
  primaryColorLight?: string;
  primaryColorDark?: string;
  landingHeroHeadline?: string;
  landingHeroSubline?: string;
  testimonials?: ITestimonial[];
  gstNumber?: string;
  panNumber?: string;
  termsAndConditions?: string;
  features?: IFeatureFlags;
  theme?: ThemeSettings;
  brandTokens?: IBrandTokens;
  regional?: IRegionalProfile;
  paymentRail?: IPaymentRailConfig;
  amenityDefinitions?: AmenityDefinition[];
}
