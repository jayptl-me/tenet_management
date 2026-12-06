/**
 * The identity-verification consent notice and its record.
 *
 * A resident's consent is a stored record, never a request flag. It counts only
 * when it names the current notice version: a stamp made under an older notice (or
 * made before notices were versioned at all) no longer opens an identity upload.
 * The resident re-consents once under the current notice, and the retired stamp is
 * kept in `consentHistory` so the record can show what was agreed and when.
 */

/**
 * Version of the consent text. Bump whenever `IDENTITY_CONSENT_TEXT` changes: every
 * stored stamp then names an older text and the gate asks for consent again.
 */
export const IDENTITY_CONSENT_VERSION = 'identity-verification-v2';

/**
 * The words the resident (or the office, on their behalf) agrees to. One text for
 * every surface; clients render this string instead of their own copy so the page
 * and the record can never drift.
 */
export const IDENTITY_CONSENT_TEXT =
  'I give statutory consent to store this document for police tenant verification under Section 223 BNS.';

export interface IdentityConsentRecord {
  version?: string;
  timestamp?: Date;
  recordedBy?: string;
  recordedVia?: 'resident' | 'office';
}

/** The consent fields stored on a tenant's `documents` sub-document. */
export interface IdentityConsentFields extends IdentityConsentRecord {
  consentGiven?: boolean;
  consentTimestamp?: Date;
  consentVersion?: string;
  consentRecordedBy?: string;
  consentRecordedVia?: 'resident' | 'office';
  consentHistory?: IdentityConsentRecord[];
}

export interface RecordIdentityConsentInput {
  recordedBy: string;
  recordedVia: 'resident' | 'office';
  now?: Date;
}

export interface RecordIdentityConsentResult {
  changed: boolean;
  reconsented: boolean;
  consentTimestamp: Date;
  consentVersion: string;
}

/**
 * True only for a stamp that names the current notice and carries the server's
 * timestamp. A missing or retired version is not today's consent.
 */
export function hasCurrentIdentityConsent(docs?: IdentityConsentFields | null): boolean {
  return (
    Boolean(docs?.consentGiven) &&
    docs?.consentTimestamp instanceof Date &&
    docs.consentVersion === IDENTITY_CONSENT_VERSION
  );
}

/**
 * Record consent under the current notice. Recording the same version twice is a
 * no-op that keeps the first timestamp; recording after a version change writes a
 * new stamp with the supplied `now` and moves the retired stamp into history.
 */
export function recordIdentityConsent(
  docs: IdentityConsentFields,
  recorded: RecordIdentityConsentInput,
): RecordIdentityConsentResult {
  if (hasCurrentIdentityConsent(docs)) {
    return {
      changed: false,
      reconsented: false,
      consentTimestamp: docs.consentTimestamp as Date,
      consentVersion: IDENTITY_CONSENT_VERSION,
    };
  }

  const retired: IdentityConsentRecord | null =
    docs.consentGiven || docs.consentTimestamp || docs.consentVersion
      ? {
          // A stamp written before notices were versioned names no text; say so
          // rather than inventing a version for it.
          version: docs.consentVersion ?? 'unversioned',
          timestamp: docs.consentTimestamp,
          recordedBy: docs.consentRecordedBy,
          recordedVia: docs.consentRecordedVia,
        }
      : null;
  if (retired) {
    docs.consentHistory = [...(docs.consentHistory ?? []), retired];
  }

  const consentTimestamp = recorded.now ?? new Date();
  docs.consentGiven = true;
  docs.consentTimestamp = consentTimestamp;
  docs.consentVersion = IDENTITY_CONSENT_VERSION;
  docs.consentRecordedBy = recorded.recordedBy;
  docs.consentRecordedVia = recorded.recordedVia;

  return {
    changed: true,
    reconsented: Boolean(retired),
    consentTimestamp,
    consentVersion: IDENTITY_CONSENT_VERSION,
  };
}
