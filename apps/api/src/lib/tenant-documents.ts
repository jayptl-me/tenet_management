/**
 * How a tenant's profile photo is exposed to a client.
 *
 * Photos use the same model as identity documents: the asset lives in private
 * authenticated storage and is served only through a short-lived signed link. A
 * photo uploaded before that model is a public asset; this module refuses to serve
 * it and reports that a re-upload is needed, rather than leaking the stored URL.
 */
import { isServiceAvailable } from './serviceAvailability.js';
import { generatePrivateDocumentUrl } from '../services/storage.service.js';

/** Same lifetime as the identity-document link. */
export const PRIVATE_PHOTO_TTL_SECONDS = 600;

export interface PhotoFields {
  photoUrl?: string;
  photoPublicId?: string;
  photoPrivate?: boolean;
  photoFormat?: string;
  idUrl?: string;
  aadhaarUrl?: string;
  idPublicId?: string;
  aadhaarPublicId?: string;
  [key: string]: unknown;
}

export type PhotoState = 'none' | 'private' | 'legacy-public' | 'signing-unavailable';

export interface PhotoAccess {
  /** A photo exists (private or legacy). */
  available: boolean;
  state: PhotoState;
  /** Present only when `state === 'private'`. */
  signedUrl?: string;
  /** True for a public asset stored before private photo storage. */
  reuploadRequired: boolean;
}

/**
 * Resolve how a stored photo may be shown.
 *
 * - no asset: `none`
 * - private authenticated asset, signed link built: `private`
 * - private asset but the signer is not configured: `signing-unavailable`
 * - public `photoUrl` with no private asset: `legacy-public` (needs a re-upload)
 */
export function photoAccess(docs?: PhotoFields | null): PhotoAccess {
  const hasPublicId = Boolean(docs?.photoPublicId);
  const hasUrl = Boolean(docs?.photoUrl);
  if (!hasPublicId && !hasUrl) {
    return { available: false, state: 'none', reuploadRequired: false };
  }

  if (docs?.photoPrivate === true && docs.photoPublicId) {
    if (!isServiceAvailable('cloudinary')) {
      // The asset is private and safe; we simply cannot mint a link right now.
      return { available: true, state: 'signing-unavailable', reuploadRequired: false };
    }
    const signedUrl = generatePrivateDocumentUrl(
      docs.photoPublicId,
      docs.photoFormat || 'jpg',
      PRIVATE_PHOTO_TTL_SECONDS,
    );
    if (signedUrl) {
      return { available: true, state: 'private', signedUrl, reuploadRequired: false };
    }
    return { available: true, state: 'signing-unavailable', reuploadRequired: false };
  }

  // A stored URL with no private id is the pre-unit public asset.
  return { available: true, state: 'legacy-public', reuploadRequired: true };
}

export interface IdentityAccess {
  /** A public id exists, so the signed document route can mint a link. */
  available: boolean;
  /** A stored legacy URL exists but no public id: upload it again. */
  reuploadRequired: boolean;
}

/**
 * Resolve how a stored identity document may be shown, from the DB-side
 * fields before any redaction. Mirrors `photoAccess` naming: `available`
 * means a signed link can be minted, `reuploadRequired` means only a
 * legacy public URL is stored. Existence on file is
 * `available || reuploadRequired`.
 */
export function identityAccess(docs?: PhotoFields | null): IdentityAccess {
  const hasPublicId = Boolean(docs?.idPublicId || docs?.aadhaarPublicId);
  if (hasPublicId) {
    return { available: true, reuploadRequired: false };
  }
  const hasStoredUrl = Boolean(docs?.idUrl || docs?.aadhaarUrl);
  if (hasStoredUrl) {
    return { available: false, reuploadRequired: true };
  }
  return { available: false, reuploadRequired: false };
}

/**
 * The Cloudinary public id of a public `upload` URL, or null when the URL is not
 * one. Used to destroy the legacy asset when a resident uploads a replacement: the
 * metadata stops pointing at it either way, but leaving the image live would keep
 * the public link working for anyone who already has it.
 *
 * The host must be Cloudinary itself: `endsWith('cloudinary.com')` also matches
 * `evilcloudinary.com`, which would have pointed a delete at someone else's asset.
 */
export function publicIdFromUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    if (host !== 'cloudinary.com' && !host.endsWith('.cloudinary.com')) return null;
    const marker = '/upload/';
    const at = parsed.pathname.indexOf(marker);
    if (at === -1) return null;
    const path = decodeURIComponent(parsed.pathname.slice(at + marker.length));
    // Strip an optional transformation/version segment like `v1712345678/`.
    const parts = path.split('/').filter((p) => p && !/^v\d+$/.test(p));
    const withoutExt = parts.join('/').replace(/\.[a-z0-9]+$/i, '');
    return withoutExt || null;
  } catch {
    return null;
  }
}

/**
 * Replace a tenant record's stored photo URL with a freshly signed link (private
 * photos) or nothing (legacy public photos), and state whether a photo exists.
 * The record is not mutated: the caller sends the returned copy.
 */
export function redactTenantPhoto<T extends { documents?: PhotoFields | null | undefined }>(
  tenant: T | null | undefined,
): Record<string, unknown> | null | undefined {
  if (!tenant) return tenant;
  const docs = tenant.documents;
  if (!docs) return tenant as Record<string, unknown>;

  const access = photoAccess(docs);
  const idAccess = identityAccess(docs);
  // Drop the stored photoUrl unconditionally: for a legacy public asset it is the
  // leak, and for a private asset it is a raw URL that does not open. The storage
  // handles go too: a public cloud name plus `photoPublicId` rebuilds the very URL
  // this unit says no longer opens, and a private public id is not a client's
  // business either. Clients read `photoAvailable` / `photoReuploadRequired`.
  // The stored identity URLs (`idUrl`/`aadhaarUrl`) go the same way: for a legacy
  // row they are the permanent public link, and for a private asset the raw stored
  // URL is never the link a client opens — viewing goes through the signed
  // document route, so the stored value never belongs in a tenant payload.
  // Clients read `idAvailable` / `idReuploadRequired` for identity existence:
  // a public id mints a signed link, a stored URL alone needs a re-upload.
  const {
    photoUrl: _storedPhotoUrl,
    photoPublicId: _photoPublicId,
    photoFormat: _photoFormat,
    idUrl: _idUrl,
    aadhaarUrl: _aadhaarUrl,
    idPublicId: _idPublicId,
    aadhaarPublicId: _aadhaarPublicId,
    ...rest
  } = docs;

  return {
    ...tenant,
    documents: {
      ...rest,
      photoUrl: access.signedUrl,
      photoAvailable: access.available,
      photoReuploadRequired: access.reuploadRequired,
      idAvailable: idAccess.available,
      idReuploadRequired: idAccess.reuploadRequired,
    },
  };
}
