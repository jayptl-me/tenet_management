/**
 * Move every legacy public profile photo into private authenticated storage.
 *
 * Before this unit a profile photo was uploaded with Cloudinary `type: 'upload'`
 * and its public `secure_url` was stored, so anyone with the link could open it.
 * The API no longer stores or serves that URL (it answers `PHOTO_REUPLOAD_REQUIRED`),
 * but the asset itself stays public at Cloudinary until it is moved. This script
 * does the move: copy the public image into `type: 'authenticated'`, record the new
 * public id, then delete the public asset.
 *
 * SAFETY
 *  - Dry run by default: prints what it would do and changes nothing.
 *  - A real write needs BOTH `--apply` and `CONFIRM_PHOTO_MIGRATION=yes`, because
 *    it rewrites tenant records and deletes public assets.
 *  - One tenant at a time. A failure on one tenant is logged and the loop goes on;
 *    the printed summary says which tenants still need attention.
 *  - The new asset is written to the tenant record BEFORE the public asset is
 *    deleted, so an interrupted run never loses the photo.
 *  - Running it against production data is a GATE E item and is not done by the
 *    lane that wrote it.
 *
 * USAGE
 *   bun run src/scripts/migrate-photos-private.ts                  # dry run
 *   CONFIRM_PHOTO_MIGRATION=yes bun run src/scripts/migrate-photos-private.ts --apply
 */
import { v2 as cloudinary } from 'cloudinary';
import type { Types } from 'mongoose';
import { connectDatabase, disconnectDatabase } from '../lib/db.js';
import { env } from '../lib/env.js';
import { logger } from '../lib/logger.js';
import { Tenant } from '../models/tenant.js';

cloudinary.config({
  cloud_name: env.CLOUDINARY_CLOUD_NAME,
  api_key: env.CLOUDINARY_API_KEY,
  api_secret: env.CLOUDINARY_API_SECRET,
  secure: true,
});

interface MigratablePhoto {
  _id: Types.ObjectId;
  photoUrl?: string;
  photoPublicId?: string;
  photoPrivate?: boolean;
}

interface Outcome {
  tenantId: string;
  result: 'moved' | 'skipped-private' | 'skipped-no-url' | 'failed';
  detail?: string;
}

/** A public id from a Cloudinary delivery URL, or null if it is not one. */
function publicIdFromUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (!parsed.hostname.endsWith('cloudinary.com')) return null;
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

async function migrateOne(photo: MigratablePhoto, apply: boolean): Promise<Outcome> {
  const tenantId = String(photo._id);
  if (photo.photoPrivate === true && photo.photoPublicId) {
    return { tenantId, result: 'skipped-private' };
  }
  const url = photo.photoUrl;
  if (!url) return { tenantId, result: 'skipped-no-url' };

  const sourceId = publicIdFromUrl(url);
  if (!sourceId) {
    return { tenantId, result: 'failed', detail: 'photoUrl is not a Cloudinary upload URL' };
  }

  if (!apply) {
    return { tenantId, result: 'moved', detail: `would copy ${sourceId} into authenticated storage` };
  }

  try {
    // Cloudinary fetches the public asset and stores the copy as authenticated.
    const copied = await cloudinary.uploader.upload(url, {
      folder: `tenet_pg/tenants/${tenantId}/kyc`,
      public_id: `photo_${Date.now()}`,
      resource_type: 'image',
      type: 'authenticated',
    });

    // Record the private asset first, so an interruption below cannot lose the
    // photo: a private id is now on the tenant and the API can sign it.
    await Tenant.updateOne(
      { _id: photo._id },
      {
        $set: {
          'documents.photoPublicId': copied.public_id,
          'documents.photoFormat': copied.format || 'jpg',
          'documents.photoPrivate': true,
        },
        $unset: { 'documents.photoUrl': '' },
      },
    );

    // Only now remove the public copy.
    await cloudinary.uploader.destroy(sourceId, { type: 'upload', resource_type: 'image' });

    return { tenantId, result: 'moved', detail: copied.public_id };
  } catch (err) {
    return {
      tenantId,
      result: 'failed',
      detail: err instanceof Error ? err.message : String(err),
    };
  }
}

async function main(): Promise<void> {
  const apply = process.argv.includes('--apply');
  if (apply && process.env.CONFIRM_PHOTO_MIGRATION !== 'yes') {
    console.error(
      'Refusing to write: set CONFIRM_PHOTO_MIGRATION=yes to run with --apply. Without it this is a dry run.',
    );
    process.exitCode = 2;
    return;
  }

  await connectDatabase();
  try {
    const photos = (await Tenant.find({
      $or: [{ 'documents.photoUrl': { $exists: true, $ne: null } }],
    })
      .select('_id documents.photoUrl documents.photoPublicId documents.photoPrivate')
      .lean()) as unknown as Array<{
      _id: Types.ObjectId;
      documents?: MigratablePhoto;
    }>;

    const candidates = photos.map((row) => ({
      _id: row._id,
      ...(row.documents ?? {}),
    }));

    logger.info(
      { mode: apply ? 'apply' : 'dry-run', candidates: candidates.length },
      'Legacy public photos found',
    );

    const outcomes: Outcome[] = [];
    for (const photo of candidates) {
      // One at a time on purpose: a failure must not roll back the others, and the
      // summary has to name exactly which tenants still need a manual re-upload.
      outcomes.push(await migrateOne(photo, apply));
    }

    const summary = outcomes.reduce<Record<string, number>>((acc, o) => {
      acc[o.result] = (acc[o.result] ?? 0) + 1;
      return acc;
    }, {});
    logger.info({ summary }, 'Photo migration finished');
    for (const o of outcomes) {
      if (o.result === 'failed') {
        logger.warn(o, 'Tenant still needs attention');
      }
    }
    if (!apply) {
      logger.info('Dry run only. Nothing was written. Re-run with --apply and CONFIRM_PHOTO_MIGRATION=yes to migrate.');
    }
  } finally {
    await disconnectDatabase();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
