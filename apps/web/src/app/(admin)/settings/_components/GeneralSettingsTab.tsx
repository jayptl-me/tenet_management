'use client';

import type { CSSProperties } from 'react';
import Image from 'next/image';
import { Input } from '@/components/ui/Input';
import {
  SettingsSection,
  getUrlError,
  hexError,
  isPreviewableUrl,
  pickerValue,
  type ConfigFormData,
} from './types';

interface GeneralSettingsTabProps {
  config: ConfigFormData;
  update: (patch: Partial<ConfigFormData>) => void;
  updateNested: <K extends keyof ConfigFormData>(
    key: K,
    patch: Partial<ConfigFormData[K]> | ((prev: ConfigFormData[K]) => ConfigFormData[K]),
  ) => void;
}

export function GeneralSettingsTab({ config, update, updateNested }: GeneralSettingsTabProps) {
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

  return (
    <SettingsSection
      title="Brand & Contact"
      description="PG name, branding, contact details, and social links"
    >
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
            placeholder="Cloudinary URL for logo"
            error={logoUrlError}
            helperText={
              logoUrlError ? undefined : 'Full https:// URL, e.g. https://res.cloudinary.com/...'
            }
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
            placeholder="Cloudinary URL for hero background"
            error={heroUrlError}
            helperText={
              heroUrlError ? undefined : 'Full https:// URL, e.g. https://res.cloudinary.com/...'
            }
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
          placeholder="+91..."
        />
        <Input
          label="Email"
          value={config.email}
          onChange={(e) => update({ email: e.target.value })}
          placeholder="contact@pg.com"
        />

        <h4 className="font-display pt-2 text-sm font-bold text-(--color-text-primary)">Address</h4>
        <p className="-mt-2 text-xs font-medium text-(--color-text-muted)">
          Saved only when line 1, city, state, and pincode are all filled; a partial address is left
          unchanged.
        </p>
        {showAddressWarning && (
          <p
            role="alert"
            className="rounded-(--radius-md) border border-(--color-warning-300) bg-(--color-warning-50) p-2.5 text-xs font-semibold text-(--color-warning-800)"
          >
            Partial address will be left unchanged on save. Fill line 1, city, state and pincode to
            update it.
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
            label="Pincode"
            value={config.address.pincode}
            onChange={(e) => updateNested('address', { pincode: e.target.value })}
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
      </div>
    </SettingsSection>
  );
}
