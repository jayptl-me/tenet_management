'use client';

import { useEffect, useId, useRef, useState } from 'react';
import {
  FileUp,
  FileText,
  Loader2,
  ExternalLink,
  ShieldCheck,
  AlertCircle,
  Lock,
  Camera,
} from 'lucide-react';
import { api } from '@/lib/api';
import { toast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { CheckboxBox } from '@/components/ui/Checkbox';
import { surfaceNestedClass } from '@/lib/field-styles';
import { clsx } from 'clsx';

export type GovIdType = 'aadhaar' | 'passport' | 'voter_id' | 'driving_license';

interface DocumentUploadProps {
  tenantId: string;
  docType: 'photo' | GovIdType | string;
  currentUrl?: string;
  /** A photo is stored but not linkable in this render (private, or legacy). */
  photoAvailable?: boolean;
  /** Stored before private photo storage: the resident must upload it again. */
  photoReuploadRequired?: boolean;
  /** A private identity document exists and can be served by signed link. */
  idAvailable?: boolean;
  /** Stored before private identity storage: the resident must upload it again. */
  idReuploadRequired?: boolean;
  idNumberMasked?: string;
  isVerified?: boolean;
  onUploaded: (data: { url: string; docType: string; idNumberMasked?: string }) => void;
}

const ID_OPTIONS: { value: GovIdType; label: string }[] = [
  { value: 'aadhaar', label: 'Masked Aadhaar Card' },
  { value: 'passport', label: 'Indian Passport' },
  { value: 'voter_id', label: 'Voter ID (EPIC)' },
  { value: 'driving_license', label: 'Driving License' },
];

const ACCEPTED_TYPES = 'image/jpeg,image/png,image/webp,application/pdf';
const MAX_SIZE_MB = 5;
const MAX_SIZE_BYTES = MAX_SIZE_MB * 1024 * 1024;

/** The one action that can fix a photo stored before private photo storage. */
const LEGACY_PHOTO_HINT =
  'This photo was saved in the old public format. Ask the resident to upload it once more so it is stored privately and served only through an expiring link.';

/**
 * A refused upload carries a server message the person can act on. Read it off
 * the error body; if there is none, return null so the caller keeps its generic
 * wording. The consent refusal is the case this exists for.
 */
async function serverMessage(err: unknown): Promise<string | null> {
  const response = (err as { response?: Response } | undefined)?.response;
  if (!response || typeof response.json !== 'function') return null;
  try {
    const body = (await response.clone().json()) as {
      error?: { message?: unknown };
    };
    const message = body?.error?.message;
    return typeof message === 'string' && message.trim() ? message.trim() : null;
  } catch {
    return null;
  }
}

/**
 * The statutory consent gate for an Aadhaar/OVD upload: nothing is sent until
 * the officer ticks the box. A profile photo carries no such requirement, so it
 * is never blocked. One named predicate, so the button's disabled state and the
 * upload guard cannot drift apart.
 */
export type NoticeState = 'loading' | 'ready' | 'failed';

/**
 * The upload stays blocked until the box is ticked AND the server's notice is on
 * screen. Recording consent against a sentence the officer never saw would put the
 * server's record and the person's agreement out of step, so a missing notice
 * blocks the upload instead of being replaced by a local fallback.
 */
export function uploadBlocked(
  isPhoto: boolean,
  consentGiven: boolean,
  noticeState: NoticeState = 'ready',
): boolean {
  if (isPhoto) return false;
  return noticeState !== 'ready' || !consentGiven;
}

/** A server timestamp as the date an officer can read back to a resident. */
function formatStamp(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

interface ConsentStateResponse {
  success: boolean;
  data?: {
    notice?: { version?: string; text?: string };
    consentGiven?: boolean;
    consentTimestamp?: string | null;
    needsConsent?: boolean;
  };
}

/**
 * The one line the stored-file row shows: the masked ID when there is one, else
 * what kind of file it is. A legacy photo says so, because the office's next step
 * is an upload rather than a view.
 */
function storedFileLabel(
  maskedId: string,
  isPhoto: boolean,
  photoReuploadRequired: boolean,
  idReuploadRequired = false,
): string {
  if (maskedId) return maskedId;
  if (!isPhoto) {
    return idReuploadRequired ? 'Identity Document (needs re-upload)' : 'Identity Document';
  }
  return photoReuploadRequired ? 'Profile Photo (needs re-upload)' : 'Profile Photo';
}

export function DocumentUpload({
  tenantId,
  docType: initialDocType,
  currentUrl,
  photoAvailable = false,
  photoReuploadRequired = false,
  idAvailable,
  idReuploadRequired = false,
  idNumberMasked: initialMaskedId,
  isVerified = false,
  onUploaded,
}: DocumentUploadProps) {
  const isPhoto = initialDocType === 'photo';
  const initialSelectedType: GovIdType =
    !isPhoto && ['aadhaar', 'passport', 'voter_id', 'driving_license'].includes(initialDocType)
      ? (initialDocType as GovIdType)
      : 'aadhaar';

  const [selectedIdType, setSelectedIdType] = useState<GovIdType>(initialSelectedType);
  const [maskedId, setMaskedId] = useState(initialMaskedId || '');
  const [consentGiven, setConsentGiven] = useState(false);
  // A photo needs no consent, so its notice is "ready" from the start; an identity
  // document waits for the server's own notice before the box can be ticked.
  const [noticeState, setNoticeState] = useState<NoticeState>(isPhoto ? 'ready' : 'loading');
  const [isUploading, setIsUploading] = useState(false);
  const [isViewing, setIsViewing] = useState(false);
  const [error, setError] = useState('');
  // The notice text and this resident's stamped consent come from the server: the
  // page must show the words the record names, never a sentence kept only here.
  const [noticeText, setNoticeText] = useState<string | null>(null);
  const [consentStampedAt, setConsentStampedAt] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // The masked-ID field is the only free-text control in this card, so it needs
  // an id the label can point at: a label above an input labels nothing.
  const maskedIdFieldId = useId();
  // The consent sentence is what a screen reader reads with the disabled Upload
  // button: a disabled control gives no reason of its own.
  const consentTextId = useId();

  const activeDocType = isPhoto ? 'photo' : selectedIdType;
  // A private photo or identity document never arrives as a URL, so "is a file
  // on record" cannot be read off `currentUrl`. It comes from the server's
  // availability flags. Identity flags override the URL check when supplied;
  // callers that still pass only a URL keep the old read.
  const hasIdFlags = idAvailable !== undefined || idReuploadRequired;
  const hasStoredFile = isPhoto
    ? Boolean(photoAvailable || photoReuploadRequired)
    : hasIdFlags
      ? Boolean(idAvailable || idReuploadRequired)
      : Boolean(currentUrl);
  // A legacy public file is on record but has no link to open: the only fix is
  // an upload, so the View button is hidden instead of offering a dead link.
  // Viewing still goes through the signed document route, never `currentUrl`.
  const canViewStoredFile = isPhoto
    ? Boolean(photoAvailable && !photoReuploadRequired)
    : hasIdFlags
      ? Boolean(idAvailable && !idReuploadRequired)
      : Boolean(currentUrl);
  const fileLabel = storedFileLabel(maskedId, isPhoto, photoReuploadRequired, idReuploadRequired);

  // Load the server's current notice and this resident's stored consent. A stamp
  // from an older notice comes back as `needsConsent`, so the box is shown empty
  // and the officer records the resident's consent again before any upload.
  useEffect(() => {
    if (isPhoto) return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await api
          .get(`tenants/${tenantId}/documents/consent`)
          .json<ConsentStateResponse>();
        if (cancelled) return;
        setNoticeText(res.data?.notice?.text ?? null);
        setConsentGiven(res.data?.consentGiven === true);
        setConsentStampedAt(formatStamp(res.data?.consentTimestamp));
        setNoticeState(res.data?.notice?.text ? 'ready' : 'failed');
      } catch {
        if (cancelled) return;
        // Never substitute a second legal sentence: a tick against words the person
        // did not see would stamp the server's version for a different text.
        setNoticeState('failed');
        setConsentGiven(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isPhoto, tenantId]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError('');

    if (file.size > MAX_SIZE_BYTES) {
      setError(`File must be under ${MAX_SIZE_MB}MB`);
      toast.error(`File too large — must be under ${MAX_SIZE_MB}MB`);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    if (uploadBlocked(isPhoto, consentGiven, noticeState)) {
      setError('Statutory resident consent is required for Indian compliance');
      toast.error('Please confirm resident consent');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setIsUploading(true);

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('docType', activeDocType);
      if (!isPhoto && maskedId.trim()) {
        formData.append('idNumberMasked', maskedId.trim());
      }
      // No consent flag in the body: the server reads the stored record, so a
      // field here would only suggest a trust this client does not have.

      const res = await api.post(`tenants/${tenantId}/documents`, { body: formData }).json<{
        success: boolean;
        data: { url: string; docType: string; idNumberMasked?: string; message: string };
      }>();

      // No success toast: the office's own message is shown by the caller's
      // onUploaded handler, which re-reads the record and renders the state the
      // server holds. A local "uploaded successfully" would claim an outcome
      // this component cannot see.
      onUploaded({
        url: res.data.url,
        docType: res.data.docType,
        idNumberMasked: res.data.idNumberMasked || maskedId,
      });
    } catch (err) {
      // The server owns the consent record. When it refuses an identity upload
      // it says exactly why, and the person needs those words plus the step to
      // take, not a generic "upload failed".
      const message = await serverMessage(err);
      if (message) {
        setError(message);
        toast.error(message);
      } else {
        setError('Failed to upload document');
        toast.error(`Failed to upload ${isPhoto ? 'Photo' : selectedIdType}`);
      }
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleConsentChange = async (checked: boolean) => {
    if (!checked) {
      setConsentGiven(false);
      return;
    }
    // Ticking the box is the moment the resident's consent is recorded on the
    // server, stamped with the server's own date and the notice version. The
    // upload then reads that record, so a tick in the browser alone can never be
    // the consent the server trusts.
    try {
      const res = await api
        .post(`tenants/${tenantId}/documents/consent`)
        .json<ConsentStateResponse>();
      setConsentGiven(true);
      setConsentStampedAt(formatStamp(res.data?.consentTimestamp));
      setError('');
    } catch (err) {
      const message = await serverMessage(err);
      setConsentGiven(false);
      setError(message ?? 'Could not record resident consent');
      toast.error(message ?? 'Could not record resident consent');
    }
  };

  const handleViewSecureDocument = async () => {
    setIsViewing(true);
    try {
      const res = await api
        .get(`tenants/${tenantId}/documents/${activeDocType}`)
        .json<{ success: boolean; data: { url: string } }>();

      if (res.data?.url) {
        window.open(res.data.url, '_blank', 'noopener,noreferrer');
      } else {
        toast.error('Document URL not found');
      }
    } catch (err) {
      // A legacy public photo is refused by design; the server's words say to
      // upload it again, which is the only step that can fix it.
      const message = await serverMessage(err);
      toast.error(message ?? 'Failed to generate secure document access link');
    } finally {
      setIsViewing(false);
    }
  };

  const title = isPhoto ? 'Resident Profile Photo' : 'Government Identity Document (OVD)';

  return (
    <div
      className={clsx(
        surfaceNestedClass,
        'rounded-[var(--radius-lg)] border border-(--border-color) p-4',
      )}
    >
      <div className="mb-3 flex items-center justify-between">
        <p className="flex items-center gap-1.5 text-sm font-semibold text-(--color-text-primary)">
          {isPhoto ? (
            <Camera className="h-4 w-4 text-(--color-brand-600)" />
          ) : (
            <Lock className="h-4 w-4 text-(--color-brand-600)" />
          )}
          {title}
        </p>
        {isVerified && (
          <span className="inline-flex items-center gap-1 rounded-full border border-(--color-success-200) bg-(--color-success-50) px-2 py-0.5 text-xs font-semibold text-(--color-success-700)">
            <ShieldCheck className="h-3 w-3" />
            Verified
          </span>
        )}
      </div>

      {!isPhoto && (
        <div className="mb-3 space-y-2.5">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div>
              {/* Select draws its own label, so the words the screen shows are
                  the words a screen reader announces (WCAG 2.5.3). */}
              <Select
                label="Document Type"
                size="compact"
                value={selectedIdType}
                options={ID_OPTIONS}
                onValueChange={(next) => setSelectedIdType(next as GovIdType)}
              />
            </div>
            <div>
              <label
                htmlFor={maskedIdFieldId}
                className="mb-1 block text-xs font-medium text-(--color-text-secondary)"
              >
                Masked ID Number
              </label>
              <input
                id={maskedIdFieldId}
                type="text"
                value={maskedId}
                onChange={(e) => setMaskedId(e.target.value)}
                placeholder={selectedIdType === 'aadhaar' ? 'XXXX-XXXX-1234' : 'Masked ID #'}
                className="w-full rounded-[var(--radius-md)] border border-(--border-color) bg-(--color-field-bg) px-2.5 py-1.5 font-mono text-xs text-(--color-text-primary) focus:border-(--color-brand-500) focus:outline-none"
              />
            </div>
          </div>

          {selectedIdType === 'aadhaar' && (
            <div className="text-11 rounded-[var(--radius-md)] border border-(--color-brand-200) bg-(--color-brand-50)/70 p-2 text-(--color-brand-900)">
              <span className="font-semibold">UIDAI Advisory:</span> Upload a Masked Aadhaar (first
              8 digits hidden). Residents can download this at{' '}
              <a
                href="https://myaadhaar.uidai.gov.in"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold underline hover:text-(--color-brand-700)"
              >
                myaadhaar.uidai.gov.in
              </a>
              .
            </div>
          )}

          <label className="text-11 flex cursor-pointer items-start gap-2 pt-0.5 text-(--color-text-secondary)">
            <CheckboxBox
              className="mt-0.5"
              checked={consentGiven}
              disabled={noticeState !== 'ready'}
              onChange={(e) => void handleConsentChange(e.target.checked)}
            />
            <span id={consentTextId}>
              {noticeState === 'ready'
                ? noticeText
                : noticeState === 'loading'
                  ? 'Loading the resident consent notice…'
                  : 'The consent notice could not be loaded. Reload this page before recording consent.'}
            </span>
          </label>
          <p className="text-11 text-(--color-text-muted)">
            {consentGiven && consentStampedAt
              ? `Consent recorded on ${consentStampedAt} under the current notice.`
              : consentGiven
                ? 'Consent recorded under the current notice.'
                : consentStampedAt
                  ? `An earlier consent was recorded on ${consentStampedAt}, under a notice that no longer counts. Tick this with the resident present.`
                  : 'Tick this with the resident present. The office stamps the date when saved.'}
          </p>
        </div>
      )}

      {isPhoto && photoReuploadRequired && (
        <div className="text-11 mb-3 rounded-[var(--radius-md)] border border-(--border-color) bg-(--color-field-bg) p-2 text-(--color-text-secondary)">
          {LEGACY_PHOTO_HINT}
        </div>
      )}

      {hasStoredFile ? (
        <div className="mb-3 flex items-center justify-between gap-2 rounded-[var(--radius-md)] border border-(--border-color) bg-(--color-field-bg) p-2">
          <div className="flex items-center gap-2 overflow-hidden">
            <FileText className="h-4 w-4 shrink-0 text-(--color-brand-600)" />
            <span className="truncate font-mono text-xs font-medium text-(--color-text-primary)">
              {fileLabel}
            </span>
          </div>
          {canViewStoredFile && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              loading={isViewing}
              onClick={handleViewSecureDocument}
              className="shrink-0 text-xs text-(--color-brand-600) hover:text-(--color-brand-700)"
            >
              <ExternalLink className="mr-1 h-3.5 w-3.5" />
              View Secure
            </Button>
          )}
        </div>
      ) : (
        <p className="mb-3 text-xs text-(--color-text-muted)">
          No document uploaded yet. Stored with 10-minute expiring signed security.
        </p>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPTED_TYPES}
        onChange={handleFileChange}
        className="hidden"
        disabled={isUploading}
      />

      <Button
        type="button"
        variant="outline"
        size="sm"
        loading={isUploading}
        disabled={uploadBlocked(isPhoto, consentGiven, noticeState)}
        aria-describedby={
          uploadBlocked(isPhoto, consentGiven, noticeState) ? consentTextId : undefined
        }
        onClick={() => fileInputRef.current?.click()}
        className="w-full justify-center"
      >
        {isUploading ? (
          <>
            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
            Encrypting & Uploading...
          </>
        ) : (
          <>
            <FileUp className="mr-1.5 h-3.5 w-3.5" />
            {hasStoredFile ? 'Replace Document' : 'Upload Document'}
          </>
        )}
      </Button>

      {error && (
        <p
          className="mt-2 flex items-center gap-1 text-xs font-medium text-(--color-danger-600)"
          role="alert"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}
