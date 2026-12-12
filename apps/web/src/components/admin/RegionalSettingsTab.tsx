'use client';

import { Globe, Check } from 'lucide-react';
import {
  ALL_IDENTITY_DOC_TYPES,
  REGIONAL_PRESETS,
  formatCurrencyAmount,
  formatRegionalDate,
  formatRegionalMonth,
  getIdentityDocLabel,
  getPhonePlaceholder,
  isValidBcp47Locale,
  isValidIsoCurrency,
  isValidRegexPattern,
  type IdentityDocType,
  type IRegionalProfile,
  type RegionalPresetKey,
} from '@pg/types';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';

interface RegionalSettingsTabProps {
  regional: IRegionalProfile;
  onChange: (next: IRegionalProfile) => void;
  onPresetSelect: (preset: RegionalPresetKey) => void;
}

const PRESET_CARDS: Array<{
  key: RegionalPresetKey;
  title: string;
  subtitle: string;
  meta: string;
}> = [
  { key: 'IN', title: 'India', subtitle: 'INR · en-IN · PIN Code', meta: '+91 · UPI' },
  {
    key: 'US',
    title: 'United States',
    subtitle: 'USD · en-US · ZIP Code',
    meta: '+1 · Bank / Link',
  },
  {
    key: 'GB',
    title: 'United Kingdom',
    subtitle: 'GBP · en-GB · Postcode',
    meta: '+44 · Bank / Link',
  },
  {
    key: 'INTL',
    title: 'International',
    subtitle: 'USD · en-US · Postal Code',
    meta: 'E.164 · Bank / Link',
  },
];

export default function RegionalSettingsTab({
  regional,
  onChange,
  onPresetSelect,
}: RegionalSettingsTabProps) {
  const localeError =
    regional.locale.trim() && !isValidBcp47Locale(regional.locale)
      ? 'Enter a valid BCP-47 locale such as en-IN, en-US, or en-GB'
      : undefined;
  const currencyError =
    regional.currency.trim() && !isValidIsoCurrency(regional.currency)
      ? 'Enter a 3-letter ISO 4217 code such as INR, USD, or GBP'
      : undefined;
  const postalPatternError =
    regional.postalCodePattern.trim() && !isValidRegexPattern(regional.postalCodePattern)
      ? 'Enter a valid regular expression pattern'
      : undefined;

  const updateField = <K extends keyof IRegionalProfile>(key: K, value: IRegionalProfile[K]) => {
    onChange({ ...regional, [key]: value });
  };

  const toggleDocType = (docType: IdentityDocType) => {
    const exists = regional.allowedIdentityDocTypes.includes(docType);
    if (exists && regional.allowedIdentityDocTypes.length <= 1) {
      return;
    }
    const nextAllowed = exists
      ? regional.allowedIdentityDocTypes.filter((d) => d !== docType)
      : [...regional.allowedIdentityDocTypes, docType];
    const nextDefault = nextAllowed.includes(regional.defaultIdentityDocType)
      ? regional.defaultIdentityDocType
      : nextAllowed[0];
    onChange({
      ...regional,
      allowedIdentityDocTypes: nextAllowed,
      defaultIdentityDocType: nextDefault,
    });
  };

  const previewCurrency = formatCurrencyAmount(12500.5, regional);
  const previewDate = formatRegionalDate('2026-12-15', regional);
  const previewMonth = formatRegionalMonth('2026-12', regional);
  const previewPhone = getPhonePlaceholder(regional);

  return (
    <div className="space-y-6">
      {/* Preset selector */}
      <section className="space-y-4 rounded-(--radius-xl) border border-(--border-color) bg-(--color-card-bg) p-6 shadow-(--shadow-card)">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="font-display text-lg font-bold text-(--color-text-primary)">
              Regional Preset
            </h3>
            <p className="mt-0.5 text-sm text-(--color-text-muted)">
              Choose a baseline profile for currency, date format, phone numbers, postal codes, and
              identity documents. Every field below remains customizable.
            </p>
          </div>
          <Globe className="h-5 w-5 shrink-0 text-(--color-brand-600)" aria-hidden />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {PRESET_CARDS.map((card) => {
            const active = regional.preset === card.key;
            return (
              <button
                key={card.key}
                type="button"
                onClick={() => onPresetSelect(card.key)}
                aria-pressed={active}
                className={`flex flex-col items-start rounded-(--radius-lg) border p-4 text-left transition-all duration-150 ${
                  active
                    ? 'border-(--color-brand-500) bg-(--color-brand-50)/60 shadow-(--shadow-sm)'
                    : 'border-(--border-color) bg-(--color-field-bg) hover:border-(--color-brand-400)'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="font-display text-sm font-bold text-(--color-text-primary)">
                    {card.title}
                  </span>
                  {active && (
                    <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-(--color-brand-600) text-white">
                      <Check className="h-3 w-3" />
                    </span>
                  )}
                </div>
                <span className="mt-1 text-xs font-medium text-(--color-text-secondary)">
                  {card.subtitle}
                </span>
                <span className="mt-2 font-mono text-xs text-(--color-text-muted)">
                  {card.meta}
                </span>
              </button>
            );
          })}
        </div>

        {/* Live formatted preview strip */}
        <div className="rounded-(--radius-lg) border border-(--border-color) bg-(--color-field-bg) p-4">
          <p className="text-xs font-semibold tracking-wide text-(--color-text-muted) uppercase">
            Live Format Preview
          </p>
          <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div>
              <p className="text-xs text-(--color-text-muted)">Currency</p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-(--color-text-primary)">
                {previewCurrency}
              </p>
            </div>
            <div>
              <p className="text-xs text-(--color-text-muted)">Date</p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-(--color-text-primary)">
                {previewDate}
              </p>
            </div>
            <div>
              <p className="text-xs text-(--color-text-muted)">Billing Month</p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-(--color-text-primary)">
                {previewMonth}
              </p>
            </div>
            <div>
              <p className="text-xs text-(--color-text-muted)">
                Phone & {regional.postalCodeLabel}
              </p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-(--color-text-primary)">
                {previewPhone} · {regional.postalCodePlaceholder}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Locale, Currency & Phone */}
      <section className="space-y-4 rounded-(--radius-xl) border border-(--border-color) bg-(--color-card-bg) p-6 shadow-(--shadow-card)">
        <div>
          <h3 className="font-display text-lg font-bold text-(--color-text-primary)">
            Locale, Currency & Phone
          </h3>
          <p className="mt-0.5 text-sm text-(--color-text-muted)">
            Controls formatting across invoices, statements, dashboards, mobile screens, and phone
            validation.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Input
            label="Country Code"
            value={regional.countryCode}
            onChange={(e) => updateField('countryCode', e.target.value.toUpperCase())}
            placeholder="IN, US, GB, INTL"
            helperText="ISO 3166-1 alpha-2 or INTL"
          />
          <Input
            label="Locale (BCP-47)"
            value={regional.locale}
            onChange={(e) => updateField('locale', e.target.value)}
            placeholder="en-IN"
            error={localeError}
            helperText={localeError ? undefined : 'Used for currency and date formatting'}
          />
          <Input
            label="Currency (ISO 4217)"
            value={regional.currency}
            onChange={(e) => updateField('currency', e.target.value.toUpperCase())}
            placeholder="INR"
            error={currencyError}
            helperText={currencyError ? undefined : '3-letter currency code, e.g. INR, USD, GBP'}
          />
          <Input
            label="Default Calling Code"
            value={regional.callingCode}
            onChange={(e) => updateField('callingCode', e.target.value)}
            placeholder="+91"
            helperText="Prefixed when normalizing local numbers"
          />
          <Select
            label="Phone Validation Mode"
            value={regional.phoneValidationMode}
            options={[
              { value: 'country', label: 'Country-specific with E.164 support' },
              { value: 'e164', label: 'Any valid E.164 international number' },
            ]}
            onValueChange={(value) =>
              updateField('phoneValidationMode', value as 'country' | 'e164')
            }
          />
        </div>
      </section>

      {/* Postal Code & Tax Labels */}
      <section className="space-y-4 rounded-(--radius-xl) border border-(--border-color) bg-(--color-card-bg) p-6 shadow-(--shadow-card)">
        <div>
          <h3 className="font-display text-lg font-bold text-(--color-text-primary)">
            Address & Tax Identifiers
          </h3>
          <p className="mt-0.5 text-sm text-(--color-text-muted)">
            Customize postal code validation and tax registration labels shown in settings and
            invoices.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Input
            label="Postal Code Label"
            value={regional.postalCodeLabel}
            onChange={(e) => updateField('postalCodeLabel', e.target.value)}
            placeholder="PIN Code"
          />
          <Input
            label="Postal Code Regex Pattern"
            value={regional.postalCodePattern}
            onChange={(e) => updateField('postalCodePattern', e.target.value)}
            placeholder="^[1-9][0-9]{5}$"
            error={postalPatternError}
            className="font-mono"
          />
          <Input
            label="Postal Code Placeholder"
            value={regional.postalCodePlaceholder}
            onChange={(e) => updateField('postalCodePlaceholder', e.target.value)}
            placeholder="560001"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Primary Tax ID Label"
            value={regional.taxIdLabels.primary}
            onChange={(e) =>
              updateField('taxIdLabels', { ...regional.taxIdLabels, primary: e.target.value })
            }
            placeholder="GSTIN, EIN, VAT Number"
          />
          <Input
            label="Secondary Tax ID Label"
            value={regional.taxIdLabels.secondary}
            onChange={(e) =>
              updateField('taxIdLabels', { ...regional.taxIdLabels, secondary: e.target.value })
            }
            placeholder="PAN, State Tax ID, Company No."
          />
        </div>
      </section>

      {/* Identity Documents (KYC) */}
      <section className="space-y-4 rounded-(--radius-xl) border border-(--border-color) bg-(--color-card-bg) p-6 shadow-(--shadow-card)">
        <div>
          <h3 className="font-display text-lg font-bold text-(--color-text-primary)">
            Identity Documents
          </h3>
          <p className="mt-0.5 text-sm text-(--color-text-muted)">
            Select which identity documents residents and staff can upload, and set the default
            option.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {ALL_IDENTITY_DOC_TYPES.map((docType) => {
            const selected = regional.allowedIdentityDocTypes.includes(docType);
            return (
              <button
                key={docType}
                type="button"
                onClick={() => toggleDocType(docType)}
                aria-pressed={selected}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  selected
                    ? 'border-(--color-brand-500) bg-(--color-brand-50) text-(--color-brand-800)'
                    : 'border-(--border-color) bg-(--color-field-bg) text-(--color-text-muted) hover:text-(--color-text-primary)'
                }`}
              >
                {selected && <Check className="h-3.5 w-3.5" />}
                {getIdentityDocLabel(docType)}
              </button>
            );
          })}
        </div>

        <div className="max-w-sm">
          <Select
            label="Default Identity Document"
            value={regional.defaultIdentityDocType}
            options={regional.allowedIdentityDocTypes.map((docType) => ({
              value: docType,
              label: getIdentityDocLabel(docType),
            }))}
            onValueChange={(value) =>
              updateField('defaultIdentityDocType', value as IdentityDocType)
            }
          />
        </div>
      </section>

      {/* Local Authority Metadata */}
      <section className="space-y-4 rounded-(--radius-xl) border border-(--border-color) bg-(--color-card-bg) p-6 shadow-(--shadow-card)">
        <div>
          <h3 className="font-display text-lg font-bold text-(--color-text-primary)">
            Resident Verification Authority
          </h3>
          <p className="mt-0.5 text-sm text-(--color-text-muted)">
            Printed on resident verification PDFs instead of hardcoded local station details.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Authority Field Label"
            value={regional.localAuthority.label}
            onChange={(e) =>
              updateField('localAuthority', {
                ...regional.localAuthority,
                label: e.target.value,
              })
            }
            placeholder={REGIONAL_PRESETS.IN.localAuthority.label}
          />
          <Input
            label="Authority Name"
            value={regional.localAuthority.authorityName}
            onChange={(e) =>
              updateField('localAuthority', {
                ...regional.localAuthority,
                authorityName: e.target.value,
              })
            }
            placeholder="e.g. Local Police Station or Municipal Registry"
          />
        </div>
        <Textarea
          label="Statutory Verification Note"
          value={regional.localAuthority.statutoryNote}
          onChange={(e) =>
            updateField('localAuthority', {
              ...regional.localAuthority,
              statutoryNote: e.target.value,
            })
          }
          rows={3}
          placeholder="Optional statutory declaration text printed on verification PDFs"
        />
      </section>
    </div>
  );
}
