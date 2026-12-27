'use client';

import { forwardRef, type ComponentPropsWithoutRef, type ComponentRef } from 'react';
import * as RadixTabs from '@radix-ui/react-tabs';
import { clsx } from 'clsx';

// ── Types ──────────────────────────────────────────────

export type TabsVariant = 'wrap' | 'segmented';

export interface TabsListProps extends ComponentPropsWithoutRef<typeof RadixTabs.List> {
  variant?: TabsVariant;
}

export interface TabsTriggerProps extends ComponentPropsWithoutRef<typeof RadixTabs.Trigger> {
  variant?: TabsVariant;
}

// ── Style Maps ─────────────────────────────────────────

const listStyles: Record<TabsVariant, string> = {
  wrap: 'flex flex-wrap gap-1.5 rounded-(--radius-xl) border border-(--border-color) bg-(--color-field-bg) p-1.5 shadow-(--shadow-xs)',
  segmented:
    'flex gap-1 rounded-xl border border-(--border-color) bg-(--color-field-bg) p-1 shadow-(--shadow-xs)',
};

const triggerStyles: Record<TabsVariant, string> = {
  wrap: [
    'font-display flex flex-shrink-0 items-center gap-2 rounded-(--radius-lg) px-3.5 py-2 text-xs font-bold tracking-tight transition-all duration-200',
    'text-(--color-text-muted) hover:bg-(--color-surface-200)/60 hover:text-(--color-text-primary)',
    'data-[state=active]:border data-[state=active]:border-(--border-color) data-[state=active]:bg-(--color-card-bg) data-[state=active]:text-(--color-text-primary) data-[state=active]:shadow-(--shadow-sm)',
  ].join(' '),
  segmented: [
    'font-display flex-1 rounded-lg px-4 py-2 text-sm font-bold transition-all duration-(--transition-duration)',
    'text-(--color-text-muted) hover:text-(--color-text-secondary)',
    'data-[state=active]:bg-(--color-card-bg) data-[state=active]:text-(--color-text-primary) data-[state=active]:shadow-(--shadow-button)',
  ].join(' '),
};

// ── Components ─────────────────────────────────────────

/**
 * Accessible tabs primitive backed by Radix Tabs.
 * Provides roving tabIndex, ArrowLeft/ArrowRight/Home/End keyboard navigation,
 * `type="button"` on triggers, and automatic aria-selected / aria-controls /
 * role="tabpanel" wiring.
 */
export const Tabs = RadixTabs.Root;

export const TabsList = forwardRef<ComponentRef<typeof RadixTabs.List>, TabsListProps>(
  ({ variant = 'wrap', className, ...props }, ref) => (
    <RadixTabs.List ref={ref} className={clsx(listStyles[variant], className)} {...props} />
  ),
);
TabsList.displayName = 'TabsList';

export const TabsTrigger = forwardRef<ComponentRef<typeof RadixTabs.Trigger>, TabsTriggerProps>(
  ({ variant = 'wrap', className, type = 'button', ...props }, ref) => (
    <RadixTabs.Trigger
      ref={ref}
      type={type}
      className={clsx(
        triggerStyles[variant],
        'focus-visible:ring-2 focus-visible:ring-(--focus-ring-color) focus-visible:ring-offset-2 focus-visible:ring-offset-(--focus-ring-offset-bg) focus-visible:outline-none',
        className,
      )}
      {...props}
    />
  ),
);
TabsTrigger.displayName = 'TabsTrigger';

export const TabsContent = forwardRef<
  ComponentRef<typeof RadixTabs.Content>,
  ComponentPropsWithoutRef<typeof RadixTabs.Content>
>(({ className, ...props }, ref) => (
  <RadixTabs.Content
    ref={ref}
    className={clsx('focus-visible:outline-none', className)}
    {...props}
  />
));
TabsContent.displayName = 'TabsContent';
