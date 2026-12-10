'use client';

import { useState, useSyncExternalStore } from 'react';
import { Save } from 'lucide-react';
import type { IFeatureFlags } from '@pg/types';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/query';
import { useApiBodyQuery } from '@/hooks/useApiQuery';
import { parseApiError } from '@/lib/errorParser';
import { Button } from '@/components/ui/Button';
import { CardSkeleton, FormFieldSkeleton, ShimmerBlock } from '@/components/ui/Skeleton';
import { triggerThemeUpdate } from '@/themes/ThemeProvider';
import AppearanceTab from '@/components/admin/AppearanceTab';
import AmenityTypesTab from '@/components/admin/AmenityTypesTab';
import { sanitizeSettingsPayload } from '@/lib/sanitize-settings-payload';
import {
  CONFIRM_OFF_FLAGS,
  SETTINGS_TABS,
  emptySubscribe,
  featureLabel,
  mapToForm,
  readHashServerSnapshot,
  readHashSnapshot,
  type AppConfigBody,
  type ConfigFormData,
  type TabKey,
} from './_components/types';
import { GeneralSettingsTab } from './_components/GeneralSettingsTab';
import {
  AdvancedSettingsTab,
  AmenitiesSettingsTab,
  PaymentSettingsTab,
  PricingSettingsTab,
  TestimonialsSettingsTab,
} from './_components/CatalogSettingsTabs';
import { FeaturesSettingsTab, SecuritySettingsTab } from './_components/FeaturesAndSecurityTabs';

export default function SettingsPage() {
  const [config, setConfig] = useState<ConfigFormData | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>('general');
  const [isSaving, setIsSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [initialSnapshot, setInitialSnapshot] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [actionError, setActionError] = useState('');

  const {
    data: appConfigBody,
    isPending: isLoading,
    error: queryError,
  } = useApiBodyQuery<AppConfigBody>(['app-config', reloadKey], 'app-config');

  const error = errorMessage(queryError) || actionError;

  const isDirty =
    config !== null && initialSnapshot !== null
      ? JSON.stringify(config) !== initialSnapshot
      : false;

  const [appliedBody, setAppliedBody] = useState<AppConfigBody | null>(null);
  if (appConfigBody && appConfigBody !== appliedBody) {
    setAppliedBody(appConfigBody);
    if (!isDirty) {
      const mapped = mapToForm(appConfigBody.data);
      setConfig(mapped);
      setInitialSnapshot(JSON.stringify(mapped));
    }
  }

  const hash = useSyncExternalStore(emptySubscribe, readHashSnapshot, readHashServerSnapshot);
  const [appliedHash, setAppliedHash] = useState<string | null>(null);

  if (appliedHash !== hash) {
    setAppliedHash(hash);
    const hashTab = hash.replace('#', '') as TabKey;
    if (hashTab && SETTINGS_TABS.some((t) => t.key === hashTab)) {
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
      const rawPayload = sanitizeSettingsPayload(
        config as unknown as Parameters<typeof sanitizeSettingsPayload>[0],
      ) as Record<string, unknown>;
      const pricing = config.roomPricing;
      const pricingIncomplete = [pricing.sharing2, pricing.sharing3, pricing.sharing4].some(
        (v) => v === '' || (typeof v === 'number' && Number.isNaN(v)),
      );
      if (pricingIncomplete) {
        delete rawPayload.roomPricing;
      }
      await api.put('app-config', { json: rawPayload }).json();
      setSaved(true);
      setInitialSnapshot(JSON.stringify(config));
      setTimeout(() => setSaved(false), 2000);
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

  if (isLoading) {
    return (
      <div className="space-y-6" aria-label="Loading settings">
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
            <span className="rounded-full border border-(--color-warning-300) bg-(--color-warning-100) px-2.5 py-1 text-xs font-bold text-(--color-warning-800)">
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

      <div
        role="tablist"
        aria-label="Settings categories"
        className="no-scrollbar flex gap-1.5 overflow-x-auto rounded-(--radius-xl) border border-(--border-color) bg-(--color-field-bg) p-1.5 shadow-(--shadow-xs)"
      >
        {SETTINGS_TABS.map((tab) => {
          const isActive = activeTab === tab.key;
          const Icon = tab.icon;
          return (
            <button
              key={tab.key}
              role="tab"
              id={`tab-${tab.key}`}
              aria-selected={isActive}
              aria-controls={`panel-${tab.key}`}
              onClick={() => handleTabChange(tab.key)}
              className={`font-display flex flex-shrink-0 items-center gap-2 rounded-(--radius-lg) px-3.5 py-2 text-xs font-bold tracking-tight transition-all duration-200 ${
                isActive
                  ? 'border border-(--border-color) bg-(--color-card-bg) text-(--color-text-primary) shadow-(--shadow-sm)'
                  : 'text-(--color-text-muted) hover:bg-(--color-surface-200)/60 hover:text-(--color-text-primary)'
              }`}
            >
              <Icon
                className={`h-4 w-4 ${isActive ? 'text-(--color-brand-600)' : 'text-(--color-text-muted)'}`}
              />
              {tab.label}
            </button>
          );
        })}
      </div>

      <div
        role="tabpanel"
        id={`panel-${activeTab}`}
        aria-labelledby={`tab-${activeTab}`}
        className="space-y-6"
      >
        {activeTab === 'general' && (
          <GeneralSettingsTab config={config} update={update} updateNested={updateNested} />
        )}

        {activeTab === 'pricing' && (
          <PricingSettingsTab
            pricing={config.roomPricing}
            onPricingChange={handlePricingChange}
          />
        )}

        {activeTab === 'payment' && (
          <PaymentSettingsTab
            upiId={config.upiId}
            upiPayeeName={config.upiPayeeName}
            onChange={update}
          />
        )}

        {activeTab === 'amenities' && (
          <AmenitiesSettingsTab
            amenities={config.amenities}
            onChange={(amenities) => update({ amenities })}
          />
        )}

        {activeTab === 'amenity-types' && (
          <AmenityTypesTab
            definitions={config.amenityDefinitions}
            onChange={(defs) => update({ amenityDefinitions: defs })}
          />
        )}

        {activeTab === 'testimonials' && (
          <TestimonialsSettingsTab
            testimonials={config.testimonials}
            onChange={(testimonials) => update({ testimonials })}
          />
        )}

        {activeTab === 'features' && (
          <FeaturesSettingsTab features={config.features} onToggle={handleFeatureToggle} />
        )}

        {activeTab === 'appearance' && (
          <AppearanceTab
            theme={config.theme ?? { preset: 'saas', mode: 'light' }}
            onChange={(theme) => update({ theme })}
          />
        )}

        {activeTab === 'security' && <SecuritySettingsTab />}

        {activeTab === 'advanced' && (
          <AdvancedSettingsTab
            gstNumber={config.gstNumber}
            panNumber={config.panNumber}
            termsAndConditions={config.termsAndConditions}
            onChange={update}
          />
        )}
      </div>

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
