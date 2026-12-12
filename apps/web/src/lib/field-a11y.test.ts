import { describe, expect, it } from 'bun:test';
import { buildFieldId, composeDescribedBy, deriveFieldIds, slugifyLabel } from './field-a11y';

describe('field-a11y helpers', () => {
  it('slugifies labels into lowercase hyphenated tokens', () => {
    expect(slugifyLabel('Move-in Date')).toBe('move-in-date');
    expect(slugifyLabel('  Emergency   Contact  ')).toBe('emergency-contact');
  });

  it('builds unique per-instance IDs from useId and optional label/prefix/fallback', () => {
    expect(buildFieldId(':r0:', { label: 'Notes', fallback: 'textarea' })).toBe('notes-:r0:');
    expect(buildFieldId(':r1:', { label: 'Notes', fallback: 'textarea' })).toBe('notes-:r1:');
    expect(buildFieldId(':r0:', { fallback: 'textarea' })).toBe('textarea-:r0:');
    expect(buildFieldId(':r0:', { label: 'Resident', prefix: 'searchable' })).toBe(
      'searchable-resident-:r0:',
    );
    expect(buildFieldId(':r0:', { prefix: 'searchable' })).toBe('searchable-:r0:');
  });

  it('prefers an explicit caller-supplied id', () => {
    expect(buildFieldId(':r0:', { id: 'custom-notes', label: 'Notes', fallback: 'textarea' })).toBe(
      'custom-notes',
    );
  });

  it('derives standard companion ARIA IDs from the base field ID', () => {
    expect(deriveFieldIds('notes-:r0:')).toEqual({
      fieldId: 'notes-:r0:',
      labelId: 'notes-:r0:-label',
      errorId: 'notes-:r0:-error',
      helperId: 'notes-:r0:-helper',
      descriptionId: 'notes-:r0:-description',
    });
  });

  it('composes aria-describedby tokens while preserving caller tokens and deduplicating', () => {
    expect(composeDescribedBy(undefined, false, null, '')).toBeUndefined();
    expect(composeDescribedBy('notes-error')).toBe('notes-error');
    expect(composeDescribedBy('notes-error', 'caller-hint extra-hint')).toBe(
      'notes-error caller-hint extra-hint',
    );
    expect(composeDescribedBy('notes-error', 'notes-error caller-hint')).toBe(
      'notes-error caller-hint',
    );
  });
});
