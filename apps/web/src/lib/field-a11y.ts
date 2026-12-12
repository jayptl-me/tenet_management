import { useId } from 'react';

export interface FieldIdOptions {
  /** Explicit caller-supplied ID; takes precedence over generated IDs. */
  id?: string;
  /** Visible field label used to build a readable slug prefix. */
  label?: string;
  /** Fallback slug when neither `id` nor `label` is provided (default `'field'`). */
  fallback?: string;
  /** Optional namespace prefix prepended before the label slug (e.g. `'searchable'`). */
  prefix?: string;
}

export interface FieldA11yIds {
  fieldId: string;
  labelId: string;
  errorId: string;
  helperId: string;
  descriptionId: string;
}

/**
 * Turns a field label into a lowercase hyphenated slug for readable DOM IDs.
 */
export function slugifyLabel(label: string): string {
  return label.trim().toLowerCase().replace(/\s+/g, '-');
}

/**
 * Builds a unique per-instance field ID from `useId()` and an optional label slug.
 * A caller-supplied `id` always wins.
 */
export function buildFieldId(
  autoId: string,
  { id, label, fallback = 'field', prefix }: FieldIdOptions = {},
): string {
  if (id) return id;
  const slug = label ? slugifyLabel(label) : '';
  const base = prefix ? (slug ? `${prefix}-${slug}` : prefix) : slug || fallback;
  return `${base}-${autoId}`;
}

/**
 * Derives standard ARIA companion IDs from a base field ID.
 */
export function deriveFieldIds(fieldId: string): FieldA11yIds {
  return {
    fieldId,
    labelId: `${fieldId}-label`,
    errorId: `${fieldId}-error`,
    helperId: `${fieldId}-helper`,
    descriptionId: `${fieldId}-description`,
  };
}

/**
 * Composes an `aria-describedby` attribute value from one or more ID strings or
 * whitespace-delimited token lists, deduplicating while preserving order.
 * Returns `undefined` when no tokens remain.
 */
export function composeDescribedBy(
  ...parts: Array<string | false | null | undefined>
): string | undefined {
  const tokens: string[] = [];
  for (const part of parts) {
    if (!part) continue;
    for (const token of part.trim().split(/\s+/)) {
      if (token && !tokens.includes(token)) {
        tokens.push(token);
      }
    }
  }
  return tokens.length > 0 ? tokens.join(' ') : undefined;
}

/**
 * Generates a unique per-instance field ID and its derived ARIA companion IDs.
 */
export function useFieldA11y(options: FieldIdOptions = {}): FieldA11yIds {
  const autoId = useId();
  const fieldId = buildFieldId(autoId, options);
  return deriveFieldIds(fieldId);
}
