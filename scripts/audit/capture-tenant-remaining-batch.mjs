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
  const monthParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
  })
    .format(now)
    .split('-')
    .map(Number);
  const previousMonthYear = monthParts[1] === 1 ? monthParts[0] - 1 : monthParts[0];
  const previousMonthNumber = monthParts[1] === 1 ? 12 : monthParts[1] - 1;
  const previousMonth = `${previousMonthYear}-${String(previousMonthNumber).padStart(2, '0')}`;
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
