'use client';

import { clsx } from 'clsx';
import { composeDescribedBy, useFieldA11y } from '@/lib/field-a11y';
import { fieldLabelClass, fieldErrorClass } from '@/lib/field-styles';

export interface CategoryChipSelectProps {
  value: string[];
  onChange: (categories: string[]) => void;
  error?: string;
  label?: string;
  className?: string;
}

const CATEGORIES = ['taste', 'variety', 'quantity', 'cleanliness', 'service'] as const;

/**
 * Chip-based multi-select for meal feedback categories.
 * Toggles membership in the value array on click.
 * Uses SaaS tokens: selected = brand, unselected = neutral field.
 */
export function CategoryChipSelect({
  value,
  onChange,
  error,
  label,
  className,
}: CategoryChipSelectProps) {
  const {
    fieldId: groupId,
    labelId,
    errorId,
  } = useFieldA11y({ label, fallback: 'category-chip-select' });
  const describedBy = composeDescribedBy(error && errorId);

  const toggle = (cat: string) => {
    if (value.includes(cat)) {
      onChange(value.filter((c) => c !== cat));
    } else {
      onChange([...value, cat]);
    }
  };

  return (
    <div className={clsx('flex flex-col gap-1.5', className)}>
      {label && (
        <span id={labelId} className={fieldLabelClass}>
          {label}
        </span>
      )}
      <div
        id={groupId}
        role="group"
        aria-labelledby={label ? labelId : undefined}
        aria-describedby={describedBy}
        className="flex flex-wrap gap-2"
      >
        {CATEGORIES.map((cat) => {
          const selected = value.includes(cat);
          return (
            <button
              key={cat}
              type="button"
              onClick={() => toggle(cat)}
              aria-pressed={selected}
              className={clsx(
                'rounded-[var(--radius-full)] border px-3 py-1.5 text-xs font-semibold capitalize transition-colors',
                selected
                  ? 'border-(--color-brand-300) bg-(--color-brand-100) text-(--color-brand-800)'
                  : 'border-(--border-color) bg-(--color-field-bg) text-(--color-text-secondary) hover:border-(--color-brand-200)',
              )}
            >
              {cat}
            </button>
          );
        })}
      </div>
      {error && (
        <p id={errorId} className={fieldErrorClass} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
