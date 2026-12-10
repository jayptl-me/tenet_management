import type { ReactNode } from 'react';
import {
  Sliders,
  IndianRupee,
  CreditCard,
  Sparkles,
  Layers,
  MessageSquareQuote,
  Cpu,
  Palette,
  ShieldCheck,
  Terminal,
  Clock,
  Shirt,
  Utensils,
  Shield,
  Bell,
  Users,
  AlertTriangle,
} from 'lucide-react';
import type {
  IAppConfig,
  IFeatureFlags,
  ITestimonial,
  ThemeSettings,
  AmenityDefinition,
} from '@pg/types';

export type TabKey =
  | 'general'
  | 'pricing'
  | 'payment'
  | 'amenities'
  | 'amenity-types'
  | 'testimonials'
  | 'features'
  | 'appearance'
  | 'security'
  | 'advanced';

export const SETTINGS_TABS: { key: TabKey; label: string; icon: typeof Sliders }[] = [
  { key: 'general', label: 'General', icon: Sliders },
  { key: 'pricing', label: 'Pricing', icon: IndianRupee },
  { key: 'payment', label: 'Payment', icon: CreditCard },
  { key: 'amenities', label: 'Landing Amenities', icon: Sparkles },
  { key: 'amenity-types', label: 'Amenity Types', icon: Layers },
  { key: 'testimonials', label: 'Testimonials', icon: MessageSquareQuote },
  { key: 'features', label: 'Features', icon: Cpu },
  { key: 'appearance', label: 'Appearance', icon: Palette },
  { key: 'security', label: 'Security', icon: ShieldCheck },
  { key: 'advanced', label: 'Advanced', icon: Terminal },
];

export interface FeatureModule {
  key: keyof IFeatureFlags;
  label: string;
  category: 'Operations & Facilities' | 'Resident Services' | 'Safety & Access';
  description: string;
  icon: typeof Clock;
  routeGuard: string;
}

export const FEATURE_MODULES: FeatureModule[] = [
  {
    key: 'attendanceEnabled',
    label: 'Attendance Tracking',
    category: 'Operations & Facilities',
    description: 'Attendance and leaves tracking with QR and admin/tenant check-in workflows.',
    icon: Clock,
    routeGuard: '/attendance, /leaves',
  },
  {
    key: 'laundryEnabled',
    label: 'Laundry & Washing Machines',
    category: 'Operations & Facilities',
    description:
      'Washing machine slot bookings, cycle timer tracking, and machine hardware controls.',
    icon: Shirt,
    routeGuard: '/laundry, /washing-machines',
  },
  {
    key: 'messFeedbackEnabled',
    label: 'Meal Feedback & Menus',
    category: 'Resident Services',
    description: 'Weekly mess schedules, daily meal menus, and resident quality ratings.',
    icon: Utensils,
    routeGuard: '/meals, /menus',
  },
  {
    key: 'guardianPortalEnabled',
    label: 'Guardian Ward Portal',
    category: 'Resident Services',
    description:
      'Dedicated portal for parents and guardians to monitor resident status and billing.',
    icon: Shield,
    routeGuard: '/guardians',
  },
  {
    key: 'noticeBoardEnabled',
    label: 'Digital Notice Board',
    category: 'Resident Services',
    description: 'Property-wide announcement broadcasts, circulars, and community feed.',
    icon: Bell,
    routeGuard: '/notices',
  },
  {
    key: 'visitorManagementEnabled',
    label: 'Visitor Gate-Pass Flow',
    category: 'Safety & Access',
    description: 'Guest check-in, digital gate passes, and resident host verification.',
    icon: Users,
    routeGuard: '/visitors',
  },
  {
    key: 'emergencyAlertsEnabled',
    label: 'Emergency Broadcasts',
    category: 'Safety & Access',
    description: 'Instant high-priority alerts with automated push and SMS triggers.',
    icon: AlertTriangle,
    routeGuard: '/notifications/emergency',
  },
];

export const defaultFeatureFlags: IFeatureFlags = {
  attendanceEnabled: false,
  laundryEnabled: true,
  messFeedbackEnabled: true,
  visitorManagementEnabled: true,
  guardianPortalEnabled: true,
  noticeBoardEnabled: true,
  emergencyAlertsEnabled: true,
};

export const emptyTestimonial: ITestimonial = { name: '', occupation: '', rating: 5, quote: '' };

export const CONFIRM_OFF_FLAGS: (keyof IFeatureFlags)[] = [
  'attendanceEnabled',
  'laundryEnabled',
  'visitorManagementEnabled',
  'guardianPortalEnabled',
  'noticeBoardEnabled',
];

const HEX_RE = /^#[0-9A-Fa-f]{6}$/;
const UPI_RE = /^[\w.-]{2,64}@[a-zA-Z]{2,64}$/;
const GST_RE = /^\d{2}[A-Z]{5}[0-9]{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/;
const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

export function hexError(value: string, allowEmpty = false): string | undefined {
  const trimmed = value.trim();
  if (trimmed === '') {
    return allowEmpty ? undefined : 'Use #RRGGBB format (e.g. #f59e0b)';
  }
  return HEX_RE.test(trimmed) ? undefined : 'Use #RRGGBB format (e.g. #f59e0b)';
}

export function pickerValue(value: string, fallback: string): string {
  const trimmed = value.trim();
  return HEX_RE.test(trimmed) ? trimmed : fallback;
}

export function getUrlError(value: string): string | undefined {
  const trimmed = value.trim();
  if (trimmed === '') return undefined;
  try {
    new URL(trimmed);
    return undefined;
  } catch {
    return 'Enter a valid URL starting with https://';
  }
}

export function isPreviewableUrl(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed === '') return false;
  try {
    new URL(trimmed);
    return true;
  } catch {
    return false;
  }
}

export function getUpiError(value: string): string | undefined {
  const trimmed = value.trim();
  if (trimmed === '') return undefined;
  return UPI_RE.test(trimmed) ? undefined : 'Use the something@bank format (e.g. name@okhdfcbank)';
}

export function getGstWarning(value: string): string | undefined {
  const trimmed = value.trim();
  if (trimmed === '') return undefined;
  return GST_RE.test(trimmed.toUpperCase())
    ? undefined
    : 'GSTIN is usually 15 characters (e.g. 22AAAAA0000A1Z5)';
}

export function getPanWarning(value: string): string | undefined {
  const trimmed = value.trim();
  if (trimmed === '') return undefined;
  return PAN_RE.test(trimmed.toUpperCase())
    ? undefined
    : 'PAN is usually 10 characters (e.g. AAAAA0000A)';
}

export function passwordStrengthHint(value: string): string {
  if (value === '') return 'Use 8+ characters with mixed case and a digit';
  const okLength = value.length >= 8;
  const hasLower = /[a-z]/.test(value);
  const hasUpper = /[A-Z]/.test(value);
  const hasDigit = /\d/.test(value);
  if (okLength && hasLower && hasUpper && hasDigit) {
    return 'Strong password: 8+ characters with mixed case and a digit';
  }
  return 'Use 8+ characters with mixed case and a digit';
}

export function featureLabel(key: string): string {
  return key
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, (s) => s.toUpperCase())
    .trim();
}

export function emptySubscribe(): () => void {
  return () => {};
}

export function readHashSnapshot(): string {
  return typeof window === 'undefined' ? '' : window.location.hash;
}

export function readHashServerSnapshot(): string {
  return '';
}

export interface ConfigFormData {
  pgName: string;
  tagline: string;
  logoUrl: string;
  heroImageUrl: string;
  address: {
    line1: string;
    line2: string;
    city: string;
    state: string;
    pincode: string;
  };
  phone: string;
  email: string;
  upiId: string;
  upiPayeeName: string;
  socialLinks: {
    instagram: string;
    facebook: string;
    whatsapp: string;
    youtube: string;
  };
  googleMapsEmbedUrl: string;
  amenities: string[];
  roomPricing: {
    sharing2: number | '';
    sharing3: number | '';
    sharing4: number | '';
  };
  primaryColor: string;
  primaryColorDark: string;
  primaryColorLight?: string;
  landingHeroHeadline: string;
  landingHeroSubline: string;
  testimonials: ITestimonial[];
  gstNumber: string;
  panNumber: string;
  termsAndConditions: string;
  features: IFeatureFlags;
  theme?: ThemeSettings;
  amenityDefinitions: AmenityDefinition[];
}

export interface AppConfigBody {
  success: boolean;
  data: IAppConfig;
}

export function mapToForm(config: Partial<IAppConfig>): ConfigFormData {
  return {
    pgName: config.pgName ?? '',
    tagline: config.tagline ?? '',
    logoUrl: config.logoUrl ?? '',
    heroImageUrl: config.heroImageUrl ?? '',
    address: {
      line1: config.address?.line1 ?? '',
      line2: config.address?.line2 ?? '',
      city: config.address?.city ?? '',
      state: config.address?.state ?? '',
      pincode: config.address?.pincode ?? '',
    },
    phone: config.phone ?? '',
    email: config.email ?? '',
    upiId: config.upiId ?? '',
    upiPayeeName: config.upiPayeeName ?? '',
    socialLinks: {
      instagram: config.socialLinks?.instagram ?? '',
      facebook: config.socialLinks?.facebook ?? '',
      whatsapp: config.socialLinks?.whatsapp ?? '',
      youtube: config.socialLinks?.youtube ?? '',
    },
    googleMapsEmbedUrl: config.googleMapsEmbedUrl ?? '',
    amenities: config.amenities ?? [],
    roomPricing: {
      sharing2: config.roomPricing?.sharing2 ?? 0,
      sharing3: config.roomPricing?.sharing3 ?? 0,
      sharing4: config.roomPricing?.sharing4 ?? 0,
    },
    primaryColor: config.primaryColor ?? '#f59e0b',
    primaryColorDark: config.primaryColorDark ?? '#d97706',
    primaryColorLight: (config as { primaryColorLight?: string }).primaryColorLight ?? '',
    landingHeroHeadline: config.landingHeroHeadline ?? '',
    landingHeroSubline: config.landingHeroSubline ?? '',
    testimonials: config.testimonials ?? [],
    gstNumber: config.gstNumber ?? '',
    panNumber: config.panNumber ?? '',
    termsAndConditions: config.termsAndConditions ?? '',
    features: { ...defaultFeatureFlags, ...config.features },
    theme: config.theme ?? { preset: 'saas', mode: 'light' },
    amenityDefinitions: config.amenityDefinitions ?? [],
  };
}

export function SettingsSection({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-4 rounded-(--radius-xl) border border-(--border-color) bg-(--color-card-bg) p-6 shadow-(--shadow-card)">
      <div>
        <h3 className="font-display text-lg font-bold text-(--color-text-primary)">{title}</h3>
        <p className="mt-0.5 text-sm text-(--color-text-muted)">{description}</p>
      </div>
      {children}
    </section>
  );
}
