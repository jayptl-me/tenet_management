'use client';

import { useState, useSyncExternalStore, type CSSProperties } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import {
  Save,
  Plus,
  Trash2,
  Star,
  Lock,
  Sliders,
  Globe,
  Coins,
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
import { useAuthStore } from '@/store/auth';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/query';
import { useApiBodyQuery } from '@/hooks/useApiQuery';
import { toast } from '@/components/ui/Toast';
import { parseApiError } from '@/lib/errorParser';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { Switch } from '@/components/ui/Switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import { CardSkeleton, FormFieldSkeleton, ShimmerBlock } from '@/components/ui/Skeleton';
import { triggerThemeUpdate } from '@/themes/ThemeProvider';
import { hydrateRegionalFromAppConfig } from '@/lib/regional';
import { Select } from '@/components/ui/Select';
import {
  REGIONAL_PRESETS,
  getPhonePlaceholder,
  resolvePaymentRail,
  resolveRegionalProfile,
  type IAppConfig,
  type IFeatureFlags,
  type IPaymentRailConfig,
  type IRegionalProfile,
  type ITestimonial,
  type PaymentRailType,
  type RegionalPresetKey,
  type ThemeSettings,
  type AmenityDefinition,
} from '@pg/types';
import AppearanceTab from '@/components/admin/AppearanceTab';
import AmenityTypesTab from '@/components/admin/AmenityTypesTab';
import RegionalSettingsTab from '@/components/admin/RegionalSettingsTab';
import { sanitizeSettingsPayload } from '@/lib/sanitize-settings-payload';

type TabKey =
  | 'general'
  | 'regional'
  | 'pricing'
  | 'payment'
  | 'amenities'
  | 'amenity-types'
  | 'testimonials'
  | 'features'
  | 'appearance'
  | 'security'
  | 'advanced';

const tabs: { key: TabKey; label: string; icon: typeof Sliders }[] = [
  { key: 'general', label: 'General', icon: Sliders },
  { key: 'regional', label: 'Regional', icon: Globe },
  { key: 'pricing', label: 'Pricing', icon: Coins },
  { key: 'payment', label: 'Payment', icon: CreditCard },
  { key: 'amenities', label: 'Landing Amenities', icon: Sparkles },
  { key: 'amenity-types', label: 'Amenity Types', icon: Layers },
  { key: 'testimonials', label: 'Testimonials', icon: MessageSquareQuote },
  { key: 'features', label: 'Features', icon: Cpu },
  { key: 'appearance', label: 'Appearance', icon: Palette },
  { key: 'security', label: 'Security', icon: ShieldCheck },
  { key: 'advanced', label: 'Advanced', icon: Terminal },
];

interface FeatureModule {
  key: keyof IFeatureFlags;
  label: string;
  category: 'Operations & Facilities' | 'Resident Services' | 'Safety & Access';
  description: string;
  icon: typeof Clock;
  routeGuard: string;
}

const FEATURE_MODULES: FeatureModule[] = [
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
    key: 'messEnabled',
    label: 'Mess Menus',
    category: 'Resident Services',
    description: 'Master switch for weekly mess schedules and daily meal menus.',
    icon: Utensils,
    routeGuard: '/menus',
  },
  {
    key: 'messFeedbackEnabled',
    label: 'Meal Feedback',
    category: 'Resident Services',
    description: 'Resident meal ratings and feedback triage. Requires Mess Menus to stay enabled.',
    icon: Utensils,
    routeGuard: '/meals',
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

const defaultFeatureFlags: IFeatureFlags = {
  attendanceEnabled: false,
  laundryEnabled: true,
  messEnabled: true,
  messFeedbackEnabled: true,
  visitorManagementEnabled: true,
  guardianPortalEnabled: true,
  noticeBoardEnabled: true,
  emergencyAlertsEnabled: true,
};

const emptyTestimonial: ITestimonial = { name: '', occupation: '', rating: 5, quote: '' };

const HEX_RE = /^#[0-9A-Fa-f]{6}$/;
const UPI_RE = /^[\w.-]{2,64}@[a-zA-Z]{2,64}$/;
const GST_RE = /^\d{2}[A-Z]{5}[0-9]{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/;
const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

function hexError(value: string, allowEmpty = false): string | undefined {
  const trimmed = value.trim();
  if (trimmed === '') {
    return allowEmpty ? undefined : 'Use #RRGGBB format (e.g. #f59e0b)';
  }
  return HEX_RE.test(trimmed) ? undefined : 'Use #RRGGBB format (e.g. #f59e0b)';
}

function pickerValue(value: string, fallback: string): string {
  const trimmed = value.trim();
  return HEX_RE.test(trimmed) ? trimmed : fallback;
}

function getUrlError(value: string): string | undefined {
  const trimmed = value.trim();
  if (trimmed === '') return undefined;
  try {
    new URL(trimmed);
    return undefined;
  } catch {
    return 'Enter a valid URL starting with https://';
  }
}

function isPreviewableUrl(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed === '') return false;
  try {
    new URL(trimmed);
    return true;
  } catch {
    return false;
  }
}

function getUpiError(value: string): string | undefined {
  const trimmed = value.trim();
  if (trimmed === '') return undefined;
  return UPI_RE.test(trimmed) ? undefined : 'Use the something@bank format (e.g. name@okhdfcbank)';
}

function getGstWarning(value: string): string | undefined {
  const trimmed = value.trim();
  if (trimmed === '') return undefined;
  return GST_RE.test(trimmed.toUpperCase())
    ? undefined
    : 'GSTIN is usually 15 characters (e.g. 22AAAAA0000A1Z5)';
}

function getPanWarning(value: string): string | undefined {
  const trimmed = value.trim();
  if (trimmed === '') return undefined;
  return PAN_RE.test(trimmed.toUpperCase())
    ? undefined
    : 'PAN is usually 10 characters (e.g. AAAAA0000A)';
}

function passwordStrengthHint(value: string): string {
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

function featureLabel(key: string): string {
  return key
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, (s) => s.toUpperCase())
    .trim();
}

const CONFIRM_OFF_FLAGS: (keyof IFeatureFlags)[] = [
  'attendanceEnabled',
  'laundryEnabled',
  'messEnabled',
  'visitorManagementEnabled',
  'guardianPortalEnabled',
  'noticeBoardEnabled',
];

function emptySubscribe(): () => void {
  return () => {};
}

/** Current URL hash (`#tab`), read from `window` on the client only. */
function readHashSnapshot(): string {
  return typeof window === 'undefined' ? '' : window.location.hash;
}

function readHashServerSnapshot(): string {
  return '';
}

interface ConfigFormData {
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
  attendanceGeofence: {
    latitude?: number;
    longitude?: number;
    radiusMeters?: number;
    maxAccuracyMeters?: number;
  };
  features: IFeatureFlags;
  theme?: ThemeSettings;
  regional: IRegionalProfile;
  paymentRail: IPaymentRailConfig;
  amenityDefinitions: AmenityDefinition[];
}

interface AppConfigBody {
  success: boolean;
  data: IAppConfig;
}

function mapToForm(config: Partial<IAppConfig>): ConfigFormData {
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
    attendanceGeofence: {
      latitude: config.attendanceGeofence?.latitude,
      longitude: config.attendanceGeofence?.longitude,
      radiusMeters: config.attendanceGeofence?.radiusMeters ?? 150,
      maxAccuracyMeters: config.attendanceGeofence?.maxAccuracyMeters ?? 100,
    },
    features: { ...defaultFeatureFlags, ...config.features },
    theme: config.theme ?? { preset: 'clay', mode: 'light' },
    regional: resolveRegionalProfile(config.regional),
    paymentRail: resolvePaymentRail(config.paymentRail, config.regional),
    amenityDefinitions: config.amenityDefinitions ?? [],
  };
}

export default function SettingsPage() {
  const router = useRouter();
  const [config, setConfig] = useState<ConfigFormData | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>('general');
  const [isSaving, setIsSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [newAmenity, setNewAmenity] = useState('');
  const [amenityError, setAmenityError] = useState('');
  const [initialSnapshot, setInitialSnapshot] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [actionError, setActionError] = useState('');

  const {
    data: appConfigBody,
    isPending: isLoading,
    error: queryError,
  } = useApiBodyQuery<AppConfigBody>(['app-config', reloadKey], 'app-config');

  const error = errorMessage(queryError) || actionError;

  // Admin password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState('');
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  const isDirty =
    config !== null && initialSnapshot !== null
      ? JSON.stringify(config) !== initialSnapshot
      : false;

  // Seed the form when a payload arrives (render-time adjustment instead of an
  // effect). Each payload is seen at most once, and never while the operator has
  // unsaved edits, so a background refetch cannot clobber work in progress.
  const [appliedBody, setAppliedBody] = useState<AppConfigBody | null>(null);
  if (appConfigBody && appConfigBody !== appliedBody) {
    setAppliedBody(appConfigBody);
    if (!isDirty) {
      const mapped = mapToForm(appConfigBody.data);
      setConfig(mapped);
      setInitialSnapshot(JSON.stringify(mapped));
    }
  }

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError('');
    setPasswordSuccess('');

    if (!currentPassword) {
      setPasswordError('Current password is required');
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters long');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match');
      return;
    }

    setIsUpdatingPassword(true);
    try {
      const res = await api
        .put('auth/password', {
          json: {
            currentPassword,
            newPassword,
          },
        })
        .json<{ success: boolean; data?: { message?: string } }>();

      // The office's own message: it revoked every token, so the operator has
      // to sign in again.
      setPasswordSuccess(
        res.data?.message ?? 'Password changed successfully. Please log in again.',
      );
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => {
        useAuthStore.getState().logout();
        router.push('/login');
      }, 1500);
    } catch (err: unknown) {
      const parsed = await parseApiError(err);
      setPasswordError(parsed.message || 'Failed to update password');
      toast.error(parsed.message || 'Failed to update password');
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  // Tab persistence via URL hash. Read reactively (with an empty subscriber,
  // since `history.replaceState` does not fire `hashchange`) and applied during
  // render instead of in an effect.
  const hash = useSyncExternalStore(emptySubscribe, readHashSnapshot, readHashServerSnapshot);
  const [appliedHash, setAppliedHash] = useState<string | null>(null);

  if (appliedHash !== hash) {
    setAppliedHash(hash);
    const hashTab = hash.replace('#', '') as TabKey;
    if (hashTab && tabs.some((t) => t.key === hashTab)) {
      setActiveTab(hashTab);
    }
  }

  const handleTabChange = (key: TabKey) => {
    if (key === activeTab) return;
    if (isDirty && typeof window !== 'undefined') {
      const ok = window.confirm('You have unsaved changes. Switch tabs without saving?');
      if (!ok) return;
    }
    setActiveTab(key);
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', `#${key}`);
    }
  };

  const handleSave = async () => {
    if (!config) return;
    setIsSaving(true);
    setActionError('');
    try {
      // Never POST raw form state: empty strings fail API Zod (phone/email optional
      // but '' is not undefined; blank testimonials fail name/quote min 1).
      const rawPayload = sanitizeSettingsPayload(
        config as unknown as Parameters<typeof sanitizeSettingsPayload>[0],
      ) as Record<string, unknown>;
      // Cleared pricing fields stay empty in form state and are omitted here so the
      // server keeps its saved values instead of persisting Rs 0.
      const pricing = config.roomPricing;
      const pricingIncomplete = [pricing.sharing2, pricing.sharing3, pricing.sharing4].some(
        (v) => v === '' || (typeof v === 'number' && Number.isNaN(v)),
      );
      if (pricingIncomplete) {
        delete rawPayload.roomPricing;
      }
      await api.put('app-config', { json: rawPayload }).json();
      hydrateRegionalFromAppConfig({
        regional: config.regional,
        paymentRail: config.paymentRail,
      });
      setSaved(true);
      setInitialSnapshot(JSON.stringify(config));
      setTimeout(() => setSaved(false), 2000);
      // Trigger theme re-fetch so changes apply immediately
      if (typeof window !== 'undefined') {
        triggerThemeUpdate();
      }
    } catch (err) {
      const parsed = await parseApiError(err);
      setActionError(parsed.message || 'Failed to save settings');
    } finally {
      setIsSaving(false);
    }
  };

  const update = (patch: Partial<ConfigFormData>) => {
    setConfig((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  const updateNested = <K extends keyof ConfigFormData>(
    key: K,
    patch: Partial<ConfigFormData[K]> | ((prev: ConfigFormData[K]) => ConfigFormData[K]),
  ) => {
    setConfig((prev) => {
      if (!prev) return prev;
      const current = prev[key];
      const updated =
        typeof patch === 'function'
          ? (patch as (p: ConfigFormData[K]) => ConfigFormData[K])(current)
          : { ...(current as object), ...patch };
      return { ...prev, [key]: updated };
    });
  };

  const handlePricingChange = (field: 'sharing2' | 'sharing3' | 'sharing4', raw: string) => {
    const next: number | '' = raw === '' ? '' : Number(raw);
    const safe: number | '' = typeof next === 'number' && Number.isNaN(next) ? '' : next;
    updateNested('roomPricing', { [field]: safe } as Partial<ConfigFormData['roomPricing']>);
  };

  const handleFeatureToggle = (key: keyof IFeatureFlags, checked: boolean) => {
    if (
      CONFIRM_OFF_FLAGS.includes(key) &&
      config?.features[key] === true &&
      checked === false &&
      typeof window !== 'undefined'
    ) {
      const ok = window.confirm(
        `Turning off ${featureLabel(key)} will block its portal routes (403). Continue?`,
      );
      if (!ok) return;
    }
    updateNested('features', { [key]: checked } as Partial<IFeatureFlags>);
  };

  const addAmenity = () => {
    const trimmed = newAmenity.trim();
    if (!trimmed) return;
    const exists = (config?.amenities ?? []).some((a) => a.toLowerCase() === trimmed.toLowerCase());
    if (exists) {
      setAmenityError('This amenity already exists');
      return;
    }
    setAmenityError('');
    setConfig((prev) => (prev ? { ...prev, amenities: [...prev.amenities, trimmed] } : prev));
    setNewAmenity('');
  };

  const removeAmenity = (index: number) => {
    setConfig((prev) =>
      prev ? { ...prev, amenities: prev.amenities.filter((_, i) => i !== index) } : prev,
    );
  };

  const addTestimonial = () => {
    updateNested('testimonials', (prev) => [...prev, { ...emptyTestimonial }]);
  };

  const updateTestimonial = (index: number, patch: Partial<ITestimonial>) => {
    updateNested('testimonials', (prev) =>
      prev.map((t, i) => (i === index ? { ...t, ...patch } : t)),
    );
  };

  const removeTestimonial = (index: number) => {
    updateNested('testimonials', (prev) => prev.filter((_, i) => i !== index));
  };

  if (isLoading) {
    return (
      <div role="status" aria-busy="true" className="space-y-6" aria-label="Loading settings">
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div className="w-full max-w-sm space-y-2">
            <ShimmerBlock className="h-7 w-40" />
            <ShimmerBlock className="h-4 w-64" />
          </div>
          <ShimmerBlock className="h-11 w-44 rounded-(--radius-lg)" />
        </div>
        <ShimmerBlock className="h-11 w-full rounded-xl" />
        <CardSkeleton lines={5} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormFieldSkeleton />
          <FormFieldSkeleton />
        </div>
      </div>
    );
  }

  if (!config) {
    return (
      <div className="rounded-lg border-[length:var(--bw-strong)] border-(--color-danger-500) bg-(--color-danger-100) p-6 text-center">
        <p className="font-display text-lg font-semibold text-(--color-danger-800)">
          {error || 'Failed to load settings'}
        </p>
        <Button variant="outline" className="mt-4" onClick={() => setReloadKey((k) => k + 1)}>
          Retry
        </Button>
      </div>
    );
  }

  const logoUrlError = getUrlError(config.logoUrl);
  const heroUrlError = getUrlError(config.heroImageUrl);
  const logoPreview = isPreviewableUrl(config.logoUrl);
  const heroPreview = isPreviewableUrl(config.heroImageUrl);
  const primaryColorError = hexError(config.primaryColor);
  const primaryDarkError = hexError(config.primaryColorDark);
  const primaryLightError = hexError(config.primaryColorLight ?? '', true);
  const addressParts = [
    config.address.line1,
    config.address.city,
    config.address.state,
    config.address.pincode,
  ];
  const addressFilled = addressParts.filter((v) => v.trim() !== '').length;
  const showAddressWarning = addressFilled > 0 && addressFilled < 4;
  const upiError = config.paymentRail.type === 'upi' ? getUpiError(config.upiId) : undefined;
  const gstWarning =
    config.regional.countryCode === 'IN' ? getGstWarning(config.gstNumber) : undefined;
  const panWarning =
    config.regional.countryCode === 'IN' ? getPanWarning(config.panNumber) : undefined;
  const postalLabel = config.regional.postalCodeLabel || 'Postal Code';
  const postalPlaceholder = config.regional.postalCodePlaceholder || '';
  const phonePlaceholder = getPhonePlaceholder(config.regional);

  const handlePresetSelect = (preset: RegionalPresetKey) => {
    const nextRegional = resolveRegionalProfile(REGIONAL_PRESETS[preset]);
    const isIndia = preset === 'IN';
    update({
      regional: nextRegional,
      paymentRail: {
        ...config.paymentRail,
        type: isIndia
          ? 'upi'
          : config.paymentRail.type === 'upi'
            ? 'bank_transfer'
            : config.paymentRail.type,
        upiEnabled: isIndia,
      },
    });
  };

  const renderSection = (title: string, description: string, content: React.ReactNode) => (
    <section className="space-y-4 rounded-(--radius-xl) border border-(--border-color) bg-(--color-card-bg) p-6 shadow-(--shadow-card)">
      <div>
        <h3 className="font-display text-lg font-bold text-(--color-text-primary)">{title}</h3>
        <p className="mt-0.5 text-sm text-(--color-text-muted)">{description}</p>
      </div>
      {content}
    </section>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-2xl font-extrabold text-(--color-text-primary)">
            Settings
          </h2>
          <p className="mt-0.5 text-sm text-(--color-text-muted)">
            Configure PG brand, pricing, and features
          </p>
        </div>
        <div className="flex items-center gap-3">
          {isDirty && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-(--color-warning-800)">
              <span aria-hidden className="h-2 w-2 rounded-full bg-(--color-warning-500)" />
              Unsaved changes
            </span>
          )}
          <Button onClick={handleSave} loading={isSaving} size="lg">
            <Save className="h-5 w-5" />
            Save All Settings
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border-[length:var(--bw-strong)] border-(--color-danger-500) bg-(--color-danger-100) p-4 text-sm font-semibold text-(--color-danger-800)">
          {error}
        </div>
      )}
      {saved && (
        <div className="rounded-lg border-[length:var(--bw-strong)] border-(--color-success-500) bg-(--color-success-100) p-4 text-sm font-semibold text-(--color-success-800)">
          Settings saved successfully
        </div>
      )}

      {/* Tab bar & content */}
      <Tabs value={activeTab} onValueChange={(value) => handleTabChange(value as TabKey)}>
        <TabsList variant="wrap" aria-label="Settings categories" className="mb-6">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.key;
            const Icon = tab.icon;
            return (
              <TabsTrigger key={tab.key} variant="wrap" value={tab.key}>
                <Icon
                  className={`h-4 w-4 ${isActive ? 'text-(--color-brand-600)' : 'text-(--color-text-muted)'}`}
                />
                {tab.label}
              </TabsTrigger>
            );
          })}
        </TabsList>

        <TabsContent value="general">
          <div className="space-y-6">
            {renderSection(
              'Brand & Contact',
              'PG name, branding, contact details, and social links',
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    label="PG Name"
                    value={config.pgName}
                    onChange={(e) => update({ pgName: e.target.value })}
                  />
                  <Input
                    label="Tagline"
                    value={config.tagline}
                    onChange={(e) => update({ tagline: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Input
                    label="Logo URL"
                    value={config.logoUrl}
                    onChange={(e) => update({ logoUrl: e.target.value })}
                    placeholder="Image address for the logo"
                    error={logoUrlError}
                    helperText={logoUrlError ? undefined : 'Use the full image address.'}
                  />
                  {logoPreview && (
                    <div className="flex items-center gap-3">
                      <Image
                        key={config.logoUrl.trim()}
                        src={config.logoUrl.trim()}
                        alt="Logo preview"
                        width={56}
                        height={56}
                        unoptimized
                        className="h-14 w-14 rounded-(--radius-md) border-[length:var(--bw-default)] border-(--border-color) bg-(--color-surface-50) object-contain p-1"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                      />
                      <span className="text-xs font-medium text-(--color-text-muted)">
                        Live logo preview
                      </span>
                    </div>
                  )}
                </div>
                <div className="space-y-2">
                  <Input
                    label="Hero Image URL"
                    value={config.heroImageUrl}
                    onChange={(e) => update({ heroImageUrl: e.target.value })}
                    placeholder="Image address for the hero background"
                    error={heroUrlError}
                    helperText={heroUrlError ? undefined : 'Use the full image address.'}
                  />
                  {heroPreview && (
                    <div className="flex items-center gap-3">
                      <Image
                        key={config.heroImageUrl.trim()}
                        src={config.heroImageUrl.trim()}
                        alt="Hero preview"
                        width={112}
                        height={64}
                        unoptimized
                        className="h-16 w-28 rounded-(--radius-md) border-[length:var(--bw-default)] border-(--border-color) bg-(--color-surface-50) object-cover"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                      />
                      <span className="text-xs font-medium text-(--color-text-muted)">
                        Live hero preview
                      </span>
                    </div>
                  )}
                </div>
                <Input
                  label="Phone"
                  value={config.phone}
                  onChange={(e) => update({ phone: e.target.value })}
                  placeholder={phonePlaceholder}
                />
                <Input
                  label="Email"
                  value={config.email}
                  onChange={(e) => update({ email: e.target.value })}
                  placeholder="contact@property.com"
                />

                <h4 className="font-display pt-2 text-sm font-bold text-(--color-text-primary)">
                  Address
                </h4>
                <p className="-mt-2 text-xs font-medium text-(--color-text-muted)">
                  Saved only when line 1, city, state, and {postalLabel.toLowerCase()} are all
                  filled; a partial address is left unchanged.
                </p>
                {showAddressWarning && (
                  <p
                    role="alert"
                    className="rounded-(--radius-md) border border-(--color-warning-300) bg-(--color-warning-50) p-2.5 text-xs font-semibold text-(--color-warning-800)"
                  >
                    Partial address will be left unchanged on save. Fill line 1, city, state, and{' '}
                    {postalLabel.toLowerCase()} to update it.
                  </p>
                )}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    label="Address Line 1"
                    value={config.address.line1}
                    onChange={(e) => updateNested('address', { line1: e.target.value })}
                  />
                  <Input
                    label="Address Line 2"
                    value={config.address.line2}
                    onChange={(e) => updateNested('address', { line2: e.target.value })}
                  />
                  <Input
                    label="City"
                    value={config.address.city}
                    onChange={(e) => updateNested('address', { city: e.target.value })}
                  />
                  <Input
                    label="State"
                    value={config.address.state}
                    onChange={(e) => updateNested('address', { state: e.target.value })}
                  />
                  <Input
                    label={postalLabel}
                    value={config.address.pincode}
                    onChange={(e) => updateNested('address', { pincode: e.target.value })}
                    placeholder={postalPlaceholder}
                  />
                </div>
                <Input
                  label="Google Maps Embed URL"
                  value={config.googleMapsEmbedUrl}
                  onChange={(e) => update({ googleMapsEmbedUrl: e.target.value })}
                  placeholder="https://www.google.com/maps/embed?..."
                />

                <h4 className="font-display pt-2 text-sm font-bold text-(--color-text-primary)">
                  Social Links
                </h4>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    label="Instagram"
                    value={config.socialLinks.instagram}
                    onChange={(e) => updateNested('socialLinks', { instagram: e.target.value })}
                    placeholder="https://instagram.com/..."
                  />
                  <Input
                    label="Facebook"
                    value={config.socialLinks.facebook}
                    onChange={(e) => updateNested('socialLinks', { facebook: e.target.value })}
                    placeholder="https://facebook.com/..."
                  />
                  <Input
                    label="WhatsApp"
                    value={config.socialLinks.whatsapp}
                    onChange={(e) => updateNested('socialLinks', { whatsapp: e.target.value })}
                    placeholder="https://wa.me/..."
                  />
                  <Input
                    label="YouTube"
                    value={config.socialLinks.youtube}
                    onChange={(e) => updateNested('socialLinks', { youtube: e.target.value })}
                    placeholder="https://youtube.com/..."
                  />
                </div>

                <h4 className="font-display pt-2 text-sm font-bold text-(--color-text-primary)">
                  Branding
                </h4>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <div className="flex items-end gap-2">
                      <div className="flex-1">
                        <Input
                          label="Primary Color (hex)"
                          value={config.primaryColor}
                          onChange={(e) => update({ primaryColor: e.target.value })}
                          placeholder="#f59e0b"
                          error={primaryColorError}
                          helperText={primaryColorError ? undefined : '6-digit hex, e.g. #f59e0b'}
                        />
                      </div>
                      <input
                        type="color"
                        aria-label="Pick primary color"
                        value={pickerValue(config.primaryColor, '#f59e0b')}
                        onChange={(e) => update({ primaryColor: e.target.value })}
                        className="mb-0.5 h-10 w-12 cursor-pointer rounded-(--radius-md) border-[length:var(--bw-default)] border-(--border-color) bg-(--color-card-bg) p-1"
                      />
                    </div>
                    <div
                      className="mt-2 h-8 rounded border-[length:var(--bw-default)] border-(--border-color) bg-(--preview-bg)"
                      style={{ '--preview-bg': config.primaryColor } as CSSProperties}
                    />
                  </div>
                  <div>
                    <div className="flex items-end gap-2">
                      <div className="flex-1">
                        <Input
                          label="Primary Dark (hex)"
                          value={config.primaryColorDark}
                          onChange={(e) => update({ primaryColorDark: e.target.value })}
                          placeholder="#d97706"
                          error={primaryDarkError}
                          helperText={primaryDarkError ? undefined : '6-digit hex, e.g. #d97706'}
                        />
                      </div>
                      <input
                        type="color"
                        aria-label="Pick primary dark color"
                        value={pickerValue(config.primaryColorDark, '#d97706')}
                        onChange={(e) => update({ primaryColorDark: e.target.value })}
                        className="mb-0.5 h-10 w-12 cursor-pointer rounded-(--radius-md) border-[length:var(--bw-default)] border-(--border-color) bg-(--color-card-bg) p-1"
                      />
                    </div>
                    <div
                      className="mt-2 h-8 rounded border-[length:var(--bw-default)] border-(--border-color) bg-(--preview-bg)"
                      style={{ '--preview-bg': config.primaryColorDark } as CSSProperties}
                    />
                  </div>
                  <div>
                    <div className="flex items-end gap-2">
                      <div className="flex-1">
                        <Input
                          label="Primary Light (hex, optional)"
                          value={config.primaryColorLight ?? ''}
                          onChange={(e) => update({ primaryColorLight: e.target.value })}
                          placeholder="#fef3c7"
                          error={primaryLightError}
                          helperText={
                            primaryLightError ? undefined : 'Optional 6-digit hex, e.g. #fef3c7'
                          }
                        />
                      </div>
                      <input
                        type="color"
                        aria-label="Pick primary light color"
                        value={pickerValue(config.primaryColorLight ?? '', '#ffffff')}
                        onChange={(e) => update({ primaryColorLight: e.target.value })}
                        className="mb-0.5 h-10 w-12 cursor-pointer rounded-(--radius-md) border-[length:var(--bw-default)] border-(--border-color) bg-(--color-card-bg) p-1"
                      />
                    </div>
                    <div
                      className="mt-2 h-8 rounded border-[length:var(--bw-default)] border-(--border-color) bg-(--preview-bg)"
                      style={
                        {
                          '--preview-bg':
                            config.primaryColorLight && config.primaryColorLight.trim() !== ''
                              ? config.primaryColorLight
                              : 'transparent',
                        } as CSSProperties
                      }
                    />
                  </div>
                </div>

                <h4 className="font-display pt-2 text-sm font-bold text-(--color-text-primary)">
                  Landing Page
                </h4>
                <Input
                  label="Hero Headline"
                  value={config.landingHeroHeadline}
                  onChange={(e) => update({ landingHeroHeadline: e.target.value })}
                />
                <Input
                  label="Hero Subline"
                  value={config.landingHeroSubline}
                  onChange={(e) => update({ landingHeroSubline: e.target.value })}
                />
              </div>,
            )}
          </div>
        </TabsContent>

        <TabsContent value="regional">
          <div className="space-y-6">
            <RegionalSettingsTab
              regional={config.regional}
              onChange={(nextRegional) => update({ regional: nextRegional })}
              onPresetSelect={handlePresetSelect}
            />
          </div>
        </TabsContent>

        <TabsContent value="pricing">
          <div className="space-y-6">
            {renderSection(
              'Room Pricing',
              'Default monthly rents for each sharing type. Clear a field to keep the saved value.',
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Input
                  label={`2-Sharing (${config.regional.currency})`}
                  type="number"
                  value={config.roomPricing.sharing2}
                  onChange={(e) => handlePricingChange('sharing2', e.target.value)}
                  helperText="Empty keeps saved value"
                />
                <Input
                  label={`3-Sharing (${config.regional.currency})`}
                  type="number"
                  value={config.roomPricing.sharing3}
                  onChange={(e) => handlePricingChange('sharing3', e.target.value)}
                  helperText="Empty keeps saved value"
                />
                <Input
                  label={`4-Sharing (${config.regional.currency})`}
                  type="number"
                  value={config.roomPricing.sharing4}
                  onChange={(e) => handlePricingChange('sharing4', e.target.value)}
                  helperText="Empty keeps saved value"
                />
              </div>,
            )}
          </div>
        </TabsContent>

        <TabsContent value="payment">
          <div className="space-y-6">
            {renderSection(
              'Payment Rail & Instructions',
              'Choose how residents receive payment instructions on invoices, payment screens, and shared links',
              <div className="space-y-5">
                <div className="max-w-sm">
                  <Select
                    label="Active Payment Rail"
                    value={config.paymentRail.type}
                    options={[
                      { value: 'upi', label: 'UPI (QR & deep link)' },
                      { value: 'bank_transfer', label: 'Bank Transfer (ACH / Wire / FPS / NEFT)' },
                      { value: 'payment_link', label: 'External Payment Link' },
                    ]}
                    onValueChange={(next) => {
                      const railType = next as PaymentRailType;
                      updateNested('paymentRail', {
                        type: railType,
                        upiEnabled: railType === 'upi',
                      });
                    }}
                  />
                </div>

                {config.paymentRail.type === 'upi' && (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Input
                      label="UPI ID"
                      value={config.upiId}
                      onChange={(e) => update({ upiId: e.target.value })}
                      placeholder="pgowner@okhdfcbank"
                      error={upiError}
                      helperText={
                        upiError ? undefined : 'Format: something@bank, e.g. pgowner@okhdfcbank'
                      }
                    />
                    <Input
                      label="UPI Payee Name"
                      value={config.upiPayeeName}
                      onChange={(e) => update({ upiPayeeName: e.target.value })}
                      placeholder="Your property name"
                    />
                  </div>
                )}

                {config.paymentRail.type === 'bank_transfer' && (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Input
                      label="Account Holder Name"
                      value={config.paymentRail.bankAccountName ?? ''}
                      onChange={(e) =>
                        updateNested('paymentRail', { bankAccountName: e.target.value })
                      }
                      placeholder="Property Operating LLC"
                    />
                    <Input
                      label="Bank Name"
                      value={config.paymentRail.bankName ?? ''}
                      onChange={(e) => updateNested('paymentRail', { bankName: e.target.value })}
                      placeholder="First National Bank"
                    />
                    <Input
                      label="Account Number"
                      value={config.paymentRail.bankAccountNumber ?? ''}
                      onChange={(e) =>
                        updateNested('paymentRail', { bankAccountNumber: e.target.value })
                      }
                      className="font-mono"
                      placeholder="000123456789"
                    />
                    <Input
                      label="Routing Label"
                      value={config.paymentRail.bankRoutingLabel ?? ''}
                      onChange={(e) =>
                        updateNested('paymentRail', { bankRoutingLabel: e.target.value })
                      }
                      placeholder="Routing No. / Sort Code / IFSC"
                    />
                    <Input
                      label="Routing / Sort / IFSC Code"
                      value={config.paymentRail.bankRoutingCode ?? ''}
                      onChange={(e) =>
                        updateNested('paymentRail', { bankRoutingCode: e.target.value })
                      }
                      className="font-mono"
                      placeholder="021000021"
                    />
                    <Input
                      label="IBAN (optional)"
                      value={config.paymentRail.bankIban ?? ''}
                      onChange={(e) => updateNested('paymentRail', { bankIban: e.target.value })}
                      className="font-mono"
                      placeholder="GB29 NWBK 6016 1331 9268 19"
                    />
                  </div>
                )}

                {config.paymentRail.type === 'payment_link' && (
                  <Input
                    label="Payment Link URL"
                    value={config.paymentRail.paymentLinkUrl ?? ''}
                    onChange={(e) =>
                      updateNested('paymentRail', { paymentLinkUrl: e.target.value })
                    }
                    error={getUrlError(config.paymentRail.paymentLinkUrl ?? '')}
                    placeholder="https://pay.example.com/property"
                    helperText="Residents are directed to this link on invoices and payment screens"
                  />
                )}

                <Textarea
                  label="Payment Instructions (optional)"
                  value={config.paymentRail.paymentInstructions ?? ''}
                  onChange={(e) =>
                    updateNested('paymentRail', { paymentInstructions: e.target.value })
                  }
                  rows={3}
                  placeholder="Include invoice number as payment reference"
                />
              </div>,
            )}
          </div>
        </TabsContent>

        <TabsContent value="amenities">
          <div className="space-y-6">
            {renderSection(
              'Amenities',
              'List of amenities shown on the landing page',
              <div className="space-y-3">
                <p className="text-xs font-medium text-(--color-text-muted)">
                  Landing amenities are marketing strings shown on the public site. Amenity Types
                  are operational definitions used by floors, rooms and complaints.
                </p>
                <div className="flex gap-2">
                  <Input
                    placeholder="Add amenity (e.g. High-Speed WiFi)..."
                    value={newAmenity}
                    onChange={(e) => {
                      setNewAmenity(e.target.value);
                      if (amenityError) setAmenityError('');
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addAmenity();
                      }
                    }}
                    className="flex-1"
                  />
                  <Button variant="outline" size="sm" onClick={addAmenity}>
                    <Plus className="h-4 w-4" /> Add
                  </Button>
                </div>
                {amenityError && (
                  <p role="alert" className="text-xs font-semibold text-(--color-danger-700)">
                    {amenityError}
                  </p>
                )}
                {config.amenities.length === 0 ? (
                  <p className="py-4 text-center text-sm text-(--color-text-muted)">
                    No amenities added yet
                  </p>
                ) : (
                  <div className="space-y-2">
                    {config.amenities.map((a, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between rounded-md border-[length:var(--bw-default)] border-(--border-color) bg-(--color-field-bg) px-4 py-2"
                      >
                        <span className="text-sm font-semibold text-(--color-text-primary)">
                          {a}
                        </span>
                        <button
                          onClick={() => removeAmenity(i)}
                          className="rounded-md p-1 text-(--color-danger-500) transition-colors duration-(--transition-duration) hover:bg-(--color-danger-50)"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>,
            )}
          </div>
        </TabsContent>

        <TabsContent value="amenity-types">
          <div className="space-y-6">
            <AmenityTypesTab
              definitions={config.amenityDefinitions}
              onChange={(defs) => update({ amenityDefinitions: defs })}
            />
          </div>
        </TabsContent>

        <TabsContent value="testimonials">
          <div className="space-y-6">
            {renderSection(
              'Testimonials',
              'Reviews displayed on the landing page',
              <div className="space-y-4">
                {config.testimonials.length === 0 ? (
                  <p className="py-4 text-center text-sm text-(--color-text-muted)">
                    No testimonials added yet
                  </p>
                ) : (
                  config.testimonials.map((t, i) => (
                    <div
                      key={i}
                      className="space-y-3 rounded-md border-[length:var(--bw-default)] border-(--border-color) bg-(--color-field-bg) p-4"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-display text-sm font-bold text-(--color-text-primary)">
                          Testimonial #{i + 1}
                        </span>
                        <button
                          onClick={() => removeTestimonial(i)}
                          className="rounded-md p-1 text-(--color-danger-500) transition-colors duration-(--transition-duration) hover:bg-(--color-danger-50)"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <Input
                          label="Name"
                          value={t.name}
                          onChange={(e) => updateTestimonial(i, { name: e.target.value })}
                          helperText="Min 1 character or this card is dropped on save"
                        />
                        <Input
                          label="Occupation"
                          value={t.occupation ?? ''}
                          onChange={(e) => updateTestimonial(i, { occupation: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="font-body mb-1 block text-sm font-semibold text-(--color-text-primary)">
                          Rating
                        </label>
                        <div className="flex gap-1">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <button
                              key={star}
                              type="button"
                              onClick={() => updateTestimonial(i, { rating: star })}
                              className={`p-0.5 transition-colors duration-(--transition-duration) ${star <= t.rating ? 'text-(--color-warning-500)' : 'text-(--color-text-muted)'}`}
                            >
                              <Star
                                className="h-5 w-5"
                                fill={star <= t.rating ? 'currentColor' : 'none'}
                              />
                            </button>
                          ))}
                        </div>
                      </div>
                      <Textarea
                        label="Quote"
                        value={t.quote}
                        onChange={(e) => updateTestimonial(i, { quote: e.target.value })}
                        rows={2}
                        placeholder="Great place to stay..."
                        helperText="Min 1 character or this card is dropped on save"
                      />
                    </div>
                  ))
                )}
                <Button variant="outline" onClick={addTestimonial}>
                  <Plus className="h-4 w-4" /> Add Testimonial
                </Button>
              </div>,
            )}
          </div>
        </TabsContent>

        <TabsContent value="features">
          <div className="space-y-6">
            {renderSection(
              'Feature Toggles',
              'Enable or disable optional modules. Disabling a module blocks its portal routes with 403 Forbidden.',
              <div className="space-y-6">
                {(['Operations & Facilities', 'Resident Services', 'Safety & Access'] as const).map(
                  (category) => {
                    const modules = FEATURE_MODULES.filter((m) => m.category === category);
                    return (
                      <div key={category} className="space-y-3">
                        <div className="flex items-center gap-2">
                          <span className="font-display text-xs font-bold tracking-wider text-(--color-text-muted) uppercase">
                            {category}
                          </span>
                          <div className="h-px flex-1 bg-(--border-color)" />
                        </div>
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                          {modules.map((mod) => {
                            const isEnabled = config.features[mod.key];
                            const Icon = mod.icon;
                            return (
                              <div
                                key={mod.key}
                                className={`flex flex-col justify-between rounded-(--radius-lg) border p-4 transition-all duration-200 ${
                                  isEnabled
                                    ? 'border-(--border-color) bg-(--color-card-bg) shadow-(--shadow-xs)'
                                    : 'border-(--border-color)/60 bg-(--color-field-bg)/50 opacity-80'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-3">
                                  <div className="flex items-start gap-3">
                                    <div
                                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-(--radius-md) border ${
                                        isEnabled
                                          ? 'border-(--color-brand-200) bg-(--color-brand-50) text-(--color-brand-600)'
                                          : 'border-(--border-color) bg-(--color-surface-100) text-(--color-text-muted)'
                                      }`}
                                    >
                                      <Icon className="h-5 w-5" />
                                    </div>
                                    <div>
                                      <div className="flex items-center gap-2">
                                        <h4 className="font-display text-sm font-bold text-(--color-text-primary)">
                                          {mod.label}
                                        </h4>
                                        <span className="text-3xs rounded border border-(--border-color) bg-(--color-surface-100) px-1.5 py-0.5 font-mono text-(--color-text-muted)">
                                          403
                                        </span>
                                      </div>
                                      <p className="mt-1 text-xs text-(--color-text-secondary)">
                                        {mod.description}
                                      </p>
                                    </div>
                                  </div>
                                  <Switch
                                    id={`feature-${mod.key}`}
                                    checked={isEnabled}
                                    onChange={(e) => handleFeatureToggle(mod.key, e.target.checked)}
                                    aria-label={mod.label}
                                  />
                                </div>

                                <div className="text-2xs mt-4 flex items-center justify-between border-t border-(--border-color) pt-3">
                                  <span className="font-mono text-(--color-text-muted)">
                                    {mod.routeGuard}
                                  </span>
                                  {isEnabled ? (
                                    <span className="inline-flex items-center gap-1.5 rounded-full border border-(--color-success-200) bg-(--color-success-50) px-2 py-0.5 font-bold text-(--color-success-700)">
                                      <span className="h-1.5 w-1.5 rounded-full bg-(--color-success-500)" />
                                      Active
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1.5 rounded-full border border-(--border-color) bg-(--color-surface-100) px-2 py-0.5 font-semibold text-(--color-text-muted)">
                                      <span className="h-1.5 w-1.5 rounded-full bg-(--color-surface-400)" />
                                      Disabled
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  },
                )}
              </div>,
            )}
          </div>
        </TabsContent>

        <TabsContent value="appearance">
          <div className="space-y-6">
            <AppearanceTab
              theme={config.theme ?? { preset: 'clay', mode: 'light' }}
              onChange={(theme) => update({ theme })}
            />
          </div>
        </TabsContent>

        <TabsContent value="security">
          <div className="space-y-6">
            {renderSection(
              'Security & Attendance Verification',
              'Set attendance location rules and change the administrator password',
              <div className="space-y-6">
                <div className="rounded-(--radius-lg) border-[length:var(--bw-default)] border-(--border-color) bg-(--color-surface-50) p-4">
                  <h4 className="font-display text-sm font-bold text-(--color-text-primary)">
                    Attendance Geofence
                  </h4>
                  <p className="mt-1 text-xs text-(--color-text-muted)">
                    Required only for minors and residents whose date of birth is missing. Adults
                    self-report without location collection. Location is checked once at
                    check-in/out; raw coordinates are not stored.
                  </p>
                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Input
                      label="Geofence Latitude"
                      type="number"
                      step="any"
                      value={config.attendanceGeofence.latitude ?? ''}
                      onChange={(e) =>
                        updateNested('attendanceGeofence', {
                          latitude: e.target.value === '' ? undefined : Number(e.target.value),
                        })
                      }
                      placeholder="18.5204"
                    />
                    <Input
                      label="Geofence Longitude"
                      type="number"
                      step="any"
                      value={config.attendanceGeofence.longitude ?? ''}
                      onChange={(e) =>
                        updateNested('attendanceGeofence', {
                          longitude: e.target.value === '' ? undefined : Number(e.target.value),
                        })
                      }
                      placeholder="73.8567"
                    />
                    <Input
                      label="Allowed Radius (meters)"
                      type="number"
                      min={25}
                      max={5000}
                      value={config.attendanceGeofence.radiusMeters ?? 150}
                      onChange={(e) =>
                        updateNested('attendanceGeofence', {
                          radiusMeters: e.target.value === '' ? undefined : Number(e.target.value),
                        })
                      }
                    />
                    <Input
                      label="Maximum GPS Accuracy (meters)"
                      type="number"
                      min={10}
                      max={1000}
                      value={config.attendanceGeofence.maxAccuracyMeters ?? 100}
                      onChange={(e) =>
                        updateNested('attendanceGeofence', {
                          maxAccuracyMeters:
                            e.target.value === '' ? undefined : Number(e.target.value),
                        })
                      }
                    />
                  </div>
                </div>
                <form onSubmit={handlePasswordChange} className="max-w-md space-y-4">
                  {passwordError && (
                    <div
                      id="settings-password-error"
                      role="alert"
                      className="rounded-(--radius-md) border border-(--color-danger-300) bg-(--color-danger-50) p-3 text-sm font-medium text-(--color-danger-800)"
                    >
                      {passwordError}
                    </div>
                  )}
                  {passwordSuccess && (
                    <div className="rounded-(--radius-md) border border-(--color-success-300) bg-(--color-success-50) p-3 text-sm font-medium text-(--color-success-800)">
                      {passwordSuccess}
                    </div>
                  )}
                  <Input
                    label="Current Password"
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter your current password"
                    autoComplete="current-password"
                    aria-invalid={passwordError ? true : undefined}
                    aria-describedby={passwordError ? 'settings-password-error' : undefined}
                    required
                  />
                  <Input
                    label="New Password"
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    autoComplete="new-password"
                    helperText={passwordStrengthHint(newPassword)}
                    aria-invalid={passwordError ? true : undefined}
                    aria-describedby={passwordError ? 'settings-password-error' : undefined}
                    required
                  />
                  <Input
                    label="Confirm New Password"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    autoComplete="new-password"
                    aria-invalid={passwordError ? true : undefined}
                    aria-describedby={passwordError ? 'settings-password-error' : undefined}
                    required
                  />
                  <div className="pt-2">
                    <Button
                      type="submit"
                      loading={isUpdatingPassword}
                      disabled={isUpdatingPassword}
                    >
                      <Lock className="h-4 w-4" />
                      Update Password
                    </Button>
                  </div>
                </form>
              </div>,
            )}
          </div>
        </TabsContent>

        <TabsContent value="advanced">
          <div className="space-y-6">
            {renderSection(
              'Legal & Advanced',
              `${config.regional.taxIdLabels.primary}, ${config.regional.taxIdLabels.secondary}, and terms and conditions`,
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    label={config.regional.taxIdLabels.primary || 'Primary Tax ID'}
                    value={config.gstNumber}
                    onChange={(e) => update({ gstNumber: e.target.value })}
                    placeholder={
                      config.regional.countryCode === 'IN'
                        ? '22AAAAA0000A1Z5'
                        : 'Tax registration ID'
                    }
                    error={gstWarning}
                    helperText={
                      gstWarning
                        ? undefined
                        : config.regional.countryCode === 'IN'
                          ? '15-character GSTIN, e.g. 22AAAAA0000A1Z5'
                          : 'Printed on admin invoices when configured'
                    }
                  />
                  <Input
                    label={config.regional.taxIdLabels.secondary || 'Secondary Tax ID'}
                    value={config.panNumber}
                    onChange={(e) => update({ panNumber: e.target.value })}
                    placeholder={
                      config.regional.countryCode === 'IN' ? 'AAAAA0000A' : 'Secondary tax ID'
                    }
                    error={panWarning}
                    helperText={
                      panWarning
                        ? undefined
                        : config.regional.countryCode === 'IN'
                          ? '10-character PAN, e.g. AAAAA0000A'
                          : 'Optional secondary business or tax identifier'
                    }
                  />
                </div>
                <div>
                  <Textarea
                    label="Terms & Conditions"
                    value={config.termsAndConditions}
                    onChange={(e) => update({ termsAndConditions: e.target.value })}
                    rows={6}
                    placeholder="Terms and conditions text (supports markdown)..."
                  />
                </div>
              </div>,
            )}
          </div>
        </TabsContent>
      </Tabs>

      {/* Bottom save */}
      <div className="flex items-center gap-3 border-t-[length:var(--bw-strong)] border-t-(--color-surface-200) pt-6">
        {isDirty && (
          <span className="rounded-full border border-(--color-warning-300) bg-(--color-warning-100) px-2.5 py-1 text-xs font-bold text-(--color-warning-800)">
            Unsaved changes
          </span>
        )}
        <Button onClick={handleSave} loading={isSaving} size="lg">
          <Save className="h-5 w-5" />
          Save All Settings
        </Button>
        {saved && (
          <span className="font-display text-sm font-semibold text-(--color-success-600)">
            Settings saved
          </span>
        )}
      </div>
    </div>
  );
}
