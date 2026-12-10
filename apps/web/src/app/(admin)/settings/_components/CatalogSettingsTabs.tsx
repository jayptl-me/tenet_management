'use client';

import { useState } from 'react';
import { Plus, Trash2, Star } from 'lucide-react';
import type { ITestimonial } from '@pg/types';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import {
  SettingsSection,
  emptyTestimonial,
  getGstWarning,
  getPanWarning,
  getUpiError,
  type ConfigFormData,
} from './types';

export function PricingSettingsTab({
  pricing,
  onPricingChange,
}: {
  pricing: ConfigFormData['roomPricing'];
  onPricingChange: (field: 'sharing2' | 'sharing3' | 'sharing4', raw: string) => void;
}) {
  return (
    <SettingsSection
      title="Room Pricing"
      description="Default monthly rents for each sharing type. Clear a field to keep the saved value."
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Input
          label="2-Sharing (Rs)"
          type="number"
          value={pricing.sharing2}
          onChange={(e) => onPricingChange('sharing2', e.target.value)}
          helperText="Empty keeps saved value"
        />
        <Input
          label="3-Sharing (Rs)"
          type="number"
          value={pricing.sharing3}
          onChange={(e) => onPricingChange('sharing3', e.target.value)}
          helperText="Empty keeps saved value"
        />
        <Input
          label="4-Sharing (Rs)"
          type="number"
          value={pricing.sharing4}
          onChange={(e) => onPricingChange('sharing4', e.target.value)}
          helperText="Empty keeps saved value"
        />
      </div>
    </SettingsSection>
  );
}

export function PaymentSettingsTab({
  upiId,
  upiPayeeName,
  onChange,
}: {
  upiId: string;
  upiPayeeName: string;
  onChange: (patch: Partial<ConfigFormData>) => void;
}) {
  const upiError = getUpiError(upiId);
  return (
    <SettingsSection title="Payment Settings" description="UPI details for tenant payments">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input
          label="UPI ID"
          value={upiId}
          onChange={(e) => onChange({ upiId: e.target.value })}
          placeholder="pgowner@okhdfcbank"
          error={upiError}
          helperText={upiError ? undefined : 'Format: something@bank, e.g. pgowner@okhdfcbank'}
        />
        <Input
          label="UPI Payee Name"
          value={upiPayeeName}
          onChange={(e) => onChange({ upiPayeeName: e.target.value })}
          placeholder="Apex PG"
        />
      </div>
    </SettingsSection>
  );
}

export function AmenitiesSettingsTab({
  amenities,
  onChange,
}: {
  amenities: string[];
  onChange: (next: string[]) => void;
}) {
  const [newAmenity, setNewAmenity] = useState('');
  const [amenityError, setAmenityError] = useState('');

  const addAmenity = () => {
    const trimmed = newAmenity.trim();
    if (!trimmed) return;
    const exists = amenities.some((a) => a.toLowerCase() === trimmed.toLowerCase());
    if (exists) {
      setAmenityError('This amenity already exists');
      return;
    }
    setAmenityError('');
    onChange([...amenities, trimmed]);
    setNewAmenity('');
  };

  const removeAmenity = (index: number) => {
    onChange(amenities.filter((_, i) => i !== index));
  };

  return (
    <SettingsSection title="Amenities" description="List of amenities shown on the landing page">
      <div className="space-y-3">
        <p className="text-xs font-medium text-(--color-text-muted)">
          Landing amenities are marketing strings shown on the public site. Amenity Types are
          operational definitions used by floors, rooms and complaints.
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
        {amenities.length === 0 ? (
          <p className="py-4 text-center text-sm text-(--color-text-muted)">
            No amenities added yet
          </p>
        ) : (
          <div className="space-y-2">
            {amenities.map((a, i) => (
              <div
                key={i}
                className="flex items-center justify-between rounded-md border-[length:var(--bw-default)] border-(--border-color) bg-(--color-field-bg) px-4 py-2"
              >
                <span className="text-sm font-semibold text-(--color-text-primary)">{a}</span>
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
      </div>
    </SettingsSection>
  );
}

export function TestimonialsSettingsTab({
  testimonials,
  onChange,
}: {
  testimonials: ITestimonial[];
  onChange: (next: ITestimonial[]) => void;
}) {
  const addTestimonial = () => onChange([...testimonials, { ...emptyTestimonial }]);
  const updateTestimonial = (index: number, patch: Partial<ITestimonial>) =>
    onChange(testimonials.map((t, i) => (i === index ? { ...t, ...patch } : t)));
  const removeTestimonial = (index: number) =>
    onChange(testimonials.filter((_, i) => i !== index));

  return (
    <SettingsSection title="Testimonials" description="Reviews displayed on the landing page">
      <div className="space-y-4">
        {testimonials.length === 0 ? (
          <p className="py-4 text-center text-sm text-(--color-text-muted)">
            No testimonials added yet
          </p>
        ) : (
          testimonials.map((t, i) => (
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
      </div>
    </SettingsSection>
  );
}

export function AdvancedSettingsTab({
  gstNumber,
  panNumber,
  termsAndConditions,
  onChange,
}: {
  gstNumber: string;
  panNumber: string;
  termsAndConditions: string;
  onChange: (patch: Partial<ConfigFormData>) => void;
}) {
  const gstWarning = getGstWarning(gstNumber);
  const panWarning = getPanWarning(panNumber);

  return (
    <SettingsSection title="Legal & Advanced" description="GST, PAN, terms and conditions">
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="GST Number"
            value={gstNumber}
            onChange={(e) => onChange({ gstNumber: e.target.value })}
            placeholder="22AAAAA0000A1Z5"
            error={gstWarning}
            helperText={gstWarning ? undefined : '15-character GSTIN, e.g. 22AAAAA0000A1Z5'}
          />
          <Input
            label="PAN Number"
            value={panNumber}
            onChange={(e) => onChange({ panNumber: e.target.value })}
            placeholder="AAAAA0000A"
            error={panWarning}
            helperText={panWarning ? undefined : '10-character PAN, e.g. AAAAA0000A'}
          />
        </div>
        <div>
          <Textarea
            label="Terms & Conditions"
            value={termsAndConditions}
            onChange={(e) => onChange({ termsAndConditions: e.target.value })}
            rows={6}
            placeholder="Terms and conditions text (supports markdown)..."
          />
        </div>
      </div>
    </SettingsSection>
  );
}
