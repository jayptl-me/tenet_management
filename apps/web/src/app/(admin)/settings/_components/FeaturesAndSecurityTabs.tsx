'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Lock } from 'lucide-react';
import { toast } from 'sonner';
import type { IFeatureFlags } from '@pg/types';
import { useAuthStore } from '@/store/auth';
import { api } from '@/lib/api';
import { parseApiError } from '@/lib/errorParser';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Switch } from '@/components/ui/Switch';
import { FEATURE_MODULES, SettingsSection, passwordStrengthHint } from './types';

export function FeaturesSettingsTab({
  features,
  onToggle,
}: {
  features: IFeatureFlags;
  onToggle: (key: keyof IFeatureFlags, checked: boolean) => void;
}) {
  return (
    <SettingsSection
      title="Feature Toggles"
      description="Enable or disable optional modules. Disabling a module blocks its portal routes with 403 Forbidden."
    >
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
                    const isEnabled = features[mod.key];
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
                            onChange={(e) => onToggle(mod.key, e.target.checked)}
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
      </div>
    </SettingsSection>
  );
}

export function SecuritySettingsTab() {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState('');
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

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
      await api
        .put('auth/password', {
          json: {
            currentPassword,
            newPassword,
          },
        })
        .json();

      setPasswordSuccess('Password updated successfully. Redirecting to sign in...');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Password updated successfully. Please log in again.');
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

  return (
    <SettingsSection
      title="Admin Security & Password"
      description="Update your administrator master password credentials"
    >
      <form onSubmit={handlePasswordChange} className="max-w-md space-y-4">
        {passwordError && (
          <div className="rounded-(--radius-md) border border-(--color-danger-300) bg-(--color-danger-50) p-3 text-sm font-medium text-(--color-danger-800)">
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
          required
        />
        <Input
          label="Confirm New Password"
          type="password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          placeholder="Re-enter new password"
          autoComplete="new-password"
          required
        />
        <div className="pt-2">
          <Button type="submit" loading={isUpdatingPassword} disabled={isUpdatingPassword}>
            <Lock className="h-4 w-4" />
            Update Password
          </Button>
        </div>
      </form>
    </SettingsSection>
  );
}
