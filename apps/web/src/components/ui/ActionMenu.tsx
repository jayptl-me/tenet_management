'use client';

import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { clsx } from 'clsx';
import { ChevronDown } from 'lucide-react';
import { Button, type ButtonProps } from '@/components/ui/Button';

// ── Types ──────────────────────────────────────────────

export interface ActionMenuItem {
  label: string;
  onClick: () => void;
  icon?: React.ReactNode;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost' | 'outline';
}

export interface ActionMenuProps {
  items: ActionMenuItem[];
  label?: string;
  triggerAriaLabel?: string;
  align?: 'start' | 'center' | 'end';
  sideOffset?: number;
  triggerSize?: ButtonProps['size'];
  triggerVariant?: ButtonProps['variant'];
  className?: string;
}

// ── Component ──────────────────────────────────────────

/**
 * Accessible dropdown action menu backed by Radix DropdownMenu.
 * Supports Enter/Space opening, ArrowUp/ArrowDown/Home/End navigation,
 * typeahead, Escape dismissal, and focus restoration to the trigger.
 * Stops click propagation so triggers and items inside clickable DataTable
 * rows do not fire row navigation.
 */
export function ActionMenu({
  items,
  label = 'Actions',
  triggerAriaLabel,
  align = 'end',
  sideOffset = 4,
  triggerSize = 'xs',
  triggerVariant = 'outline',
  className,
}: ActionMenuProps) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <Button
          type="button"
          variant={triggerVariant}
          size={triggerSize}
          aria-label={triggerAriaLabel}
          onClick={(event) => event.stopPropagation()}
          className={clsx('group', className)}
        >
          {label}
          <ChevronDown
            aria-hidden="true"
            className="h-3.5 w-3.5 transition-transform duration-(--duration-surface) ease-(--ease-out-soft) group-data-[state=open]:rotate-180"
          />
        </Button>
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align={align}
          sideOffset={sideOffset}
          onClick={(event) => event.stopPropagation()}
          className={clsx(
            'motion-pop z-50 w-48 overflow-hidden rounded-(--radius-lg)',
            'border border-(--border-color) bg-(--color-card-bg) py-1 shadow-(--shadow-lg)',
          )}
        >
          {items.map((item) => (
            <DropdownMenu.Item
              key={item.label}
              disabled={item.disabled}
              onClick={(event) => event.stopPropagation()}
              onSelect={() => {
                if (!item.disabled) item.onClick();
              }}
              className={clsx(
                'flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-xs font-semibold outline-none select-none',
                'transition-colors data-[highlighted]:bg-(--color-field-bg)',
                'data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
                item.variant === 'danger'
                  ? 'text-(--color-danger-600)'
                  : 'text-(--color-text-primary)',
              )}
            >
              {item.icon}
              <span>{item.label}</span>
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
