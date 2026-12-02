#!/usr/bin/env node
/* Capture the resident portal screens in the audit order for the pinned build. */
import {
  captureBothModes,
  chromium,
  finishPortal,
  portalLoginState,
  portalResult,
} from './portal-edge-lib.mjs';

const routes = [
  ['complaints', '/tenant/complaints'],
  ['meals', '/tenant/meals'],
  ['electricity', '/tenant/electricity'],
  ['laundry', '/tenant/laundry'],
  ['washing-machines', '/tenant/washing-machines'],
  ['services', '/tenant/services'],
  ['notices', '/tenant/notices'],
  ['profile', '/tenant/profile'],
];

const now = new Date();
const browser = await chromium.launch({ headless: true });
const result = portalResult();
try {
  const state = await portalLoginState(browser);
  const previousMonthDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  previousMonthDate.setUTCMonth(previousMonthDate.getUTCMonth() - 1);
  const previousMonth = previousMonthDate.toISOString().slice(0, 7);
  routes.push(
    ['complaints-filtered', '/tenant/complaints?status=resolved'],
    ['meals-tomorrow', '/tenant/meals?day=1'],
    ['electricity-previous-month', `/tenant/electricity?month=${previousMonth}`],
  );

  for (const [slug, path] of routes) {
    try {
      await captureBothModes(browser, state, path, `batch-tenant-${slug}`);
      result.passed += 2;
      console.log(`captured batch-tenant-${slug}`);
    } catch (error) {
      result.failed += 1;
      result.notes.push(`${slug}: ${error instanceof Error ? error.message : String(error)}`);
      console.error(
        `FAILED batch-tenant-${slug}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
} finally {
  await finishPortal(browser, result, 'tenantPortalCapture');
}
