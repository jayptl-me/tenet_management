/**
 * Backfill guardian sharing for existing links (U3, ASK A-028 option A).
 *
 * Grandfathers today's visibility into the resident's recorded choice:
 * for every tenant with at least one ACTIVE guardian link, each ABSENT
 * sharing field is filled (`guardianDuesSharing='full'`,
 * `guardianAttendanceSharing='full'`) and
 * `legacySharingReviewNeeded=true` is raised when a fill happens (the
 * resident sees a review prompt and can switch either category off).
 * Fields the resident has already set are never overwritten (B2). Tenants without an active link are
 * untouched and read the schema default `hidden`. Minor wards are written
 * too — harmless, because enforcement overrides stored values to `full`
 * while the ward is a minor; the flag prompts review after they age out.
 * Leave sharing is never touched.
 *
 * SAFETY
 *  - Dry run by default: prints counts, writes nothing.
 *  - A real write needs BOTH `--apply` and
 *    `CONFIRM_GUARDIAN_SHARING_BACKFILL=yes`.
 *  - Per-field fill only (B2): a field the resident has already set (any
 *    enum value) is NEVER overwritten, on any run. Only absent
 *    (`undefined`/`null`) fields are filled with `full`, and the review
 *    flag is raised only when this run filled at least one field for
 *    that tenant — so re-running after a resident customised (or cleared
 *    the flag by saving) is a no-op for their choices, forever.
 *  - Rollback: clear the two fields + flag on the same selection (the
 *    `?? 'hidden'` fallback then restores strictest behaviour).
 *  - Running this against production data is a GATE E item. The lane that
 *    wrote it exercised it only against in-memory test databases.
 *
 * USAGE
 *   bun run src/scripts/backfill-guardian-sharing.ts                    # dry run
 *   CONFIRM_GUARDIAN_SHARING_BACKFILL=yes bun run src/scripts/backfill-guardian-sharing.ts --apply
 */
import { connectDatabase, disconnectDatabase } from '../lib/db.js';
import { logger } from '../lib/logger.js';
import { Tenant } from '../models/tenant.js';
import { Guardian } from '../models/guardian.js';

export interface BackfillResult {
  /** Tenant ids receiving at least one filled field in this run. */
  selected: string[];
  /** Dry-run count of tenants that would be updated (equals selected.length). */
  wouldUpdate: number;
  /** Tenants actually written (0 in dry-run). */
  updated: number;
  /** Linked tenants needing no fill (every field already set). */
  alreadyUpdated: number;
  /** Tenants with no active guardian link (never selected). */
  noGuardian: number;
  totalTenants: number;
}

export async function runBackfill(opts: { apply: boolean }): Promise<BackfillResult> {
  const guardianRows = await Guardian.find({ isActive: true }).select('tenantId').lean();
  const linkedTenantIds = new Set(
    (guardianRows as unknown as Array<Record<string, unknown>>).map((g) => String(g.tenantId)),
  );

  const tenants = await Tenant.find({}).select('privacy').lean();
  const selected: string[] = [];
  let alreadyUpdated = 0;
  let noGuardian = 0;

  // B2: fill per field, never overwrite. `fills` holds the exact $set
  // payload per selected tenant (absent sharing fields, plus the review
  // flag iff at least one field is being filled for that tenant).
  const fills = new Map<string, Record<string, string | boolean>>();
  for (const row of tenants as unknown as Array<Record<string, unknown>>) {
    const tenantId = String(row._id);
    if (!linkedTenantIds.has(tenantId)) {
      noGuardian += 1;
      continue;
    }
    const privacy = (row.privacy as Record<string, unknown> | undefined) ?? {};
    const fill: Record<string, string | boolean> = {};
    if (privacy.guardianDuesSharing == null) {
      fill['privacy.guardianDuesSharing'] = 'full';
    }
    if (privacy.guardianAttendanceSharing == null) {
      fill['privacy.guardianAttendanceSharing'] = 'full';
    }
    if (Object.keys(fill).length === 0) {
      alreadyUpdated += 1;
      continue;
    }
    fill['privacy.legacySharingReviewNeeded'] = true;
    fills.set(tenantId, fill);
    selected.push(tenantId);
  }

  let updated = 0;
  if (opts.apply) {
    for (const [tenantId, fill] of fills) {
      const res = await Tenant.updateOne({ _id: tenantId }, { $set: fill });
      updated += res.modifiedCount ?? 0;
    }
  }

  return {
    selected,
    wouldUpdate: selected.length,
    updated,
    alreadyUpdated,
    noGuardian,
    totalTenants: tenants.length,
  };
}

async function main(): Promise<void> {
  const apply = process.argv.includes('--apply');
  if (apply && process.env.CONFIRM_GUARDIAN_SHARING_BACKFILL !== 'yes') {
    logger.error('Refusing --apply without CONFIRM_GUARDIAN_SHARING_BACKFILL=yes. Dry run only.');
    process.exitCode = 1;
    return;
  }
  await connectDatabase();
  try {
    const result = await runBackfill({ apply });
    logger.info(
      {
        mode: apply ? 'apply' : 'dry-run',
        wouldUpdate: result.wouldUpdate,
        updated: result.updated,
        alreadyUpdated: result.alreadyUpdated,
        noGuardian: result.noGuardian,
        totalTenants: result.totalTenants,
      },
      'Guardian sharing backfill finished',
    );
    if (!apply) {
      logger.info(
        'Dry run only. Nothing was written. Re-run with --apply and CONFIRM_GUARDIAN_SHARING_BACKFILL=yes to backfill.',
      );
    }
  } finally {
    await disconnectDatabase();
  }
}

// CLI only when this file is the entrypoint (tests import the functions).
const isCli = process.argv[1]?.endsWith('backfill-guardian-sharing.ts') ?? false;
if (isCli) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
