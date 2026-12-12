'use client';

import * as RadixTabs from '@radix-ui/react-tabs';
import { clsx } from 'clsx';

// ── Types ──────────────────────────────────────────────

export interface StatusTab {
  key: string;
  label: string;
  count: number | null;
  tone?: 'default' | 'success' | 'warning' | 'danger' | 'brand';
}

export interface StatusTabsProps {
  tabs: StatusTab[];
  active: string;
  onChange: (key: string) => void;
  className?: string;
  /** Accessible label for the tablist (default "Filter by status"). */
  ariaLabel?: string;
  /** External tabpanel element id controlled by these status tabs. */
  panelId?: string;
  /** Optional filtered content rendered inside a linked Radix Tabs.Content panel. */
  children?: React.ReactNode;
}

// ── Helpers ────────────────────────────────────────────

const EMPTY_TAB_VALUE = '__all__';

function toRadixValue(key: string): string {
  return key === '' ? EMPTY_TAB_VALUE : key;
}

function fromRadixValue(value: string): string {
  return value === EMPTY_TAB_VALUE ? '' : value;
}

const countTone: Record<NonNullable<StatusTab['tone']>, string> = {
  default: 'text-(--color-text-muted)',
  success: 'text-(--color-success-600)',
  warning: 'text-(--color-warning-600)',
  danger: 'text-(--color-danger-600)',
  brand: 'text-(--color-brand-600)',
};

// ── Component ──────────────────────────────────────────

/** Underlined tab strip with live counts — one row per status question. */
export function StatusTabs({
  tabs,
  active,
  onChange,
  className,
  ariaLabel = 'Filter by status',
  panelId,
  children,
}: StatusTabsProps) {
  const activeValue = toRadixValue(active);
  const hasChildren = children !== undefined;

  return (
    <RadixTabs.Root
      value={activeValue}
      onValueChange={(nextValue) => onChange(fromRadixValue(nextValue))}
    >
      <RadixTabs.List
        className={clsx(
          'flex items-center gap-1 overflow-x-auto border-b border-(--border-color)',
          className,
        )}
        aria-label={ariaLabel}
      >
        {tabs.map((tab) => {
          const tabValue = toRadixValue(tab.key);
          const selected = tab.key === active;
          return (
            <RadixTabs.Trigger
              key={tab.key}
              value={tabValue}
              type="button"
              {...(!hasChildren ? { 'aria-controls': panelId } : {})}
              className={clsx(
                'text-13 relative flex shrink-0 items-center gap-1.5 px-3 py-2.5 transition-colors',
                'focus-visible:ring-2 focus-visible:ring-(--focus-ring-color) focus-visible:outline-none focus-visible:ring-inset',
                selected
                  ? 'font-bold text-(--color-text-primary)'
                  : 'font-medium text-(--color-text-secondary) hover:text-(--color-text-primary)',
              )}
            >
              {tab.label}
              {tab.count != null && (
                <span
                  className={clsx(
                    'text-10 rounded-[var(--radius-full)] px-1.5 py-0.5 font-bold tabular-nums',
                    selected
                      ? 'bg-(--color-brand-100) text-(--color-brand-700)'
                      : countTone[tab.tone ?? 'default'],
                  )}
                >
                  {tab.count}
                </span>
              )}
              {selected && (
                <span
                  aria-hidden
                  className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-(--color-brand-500)"
                />
              )}
            </RadixTabs.Trigger>
          );
        })}
      </RadixTabs.List>
      {hasChildren ? (
        <RadixTabs.Content value={activeValue} className="focus-visible:outline-none">
          {children}
        </RadixTabs.Content>
      ) : null}
    </RadixTabs.Root>
  );
}
