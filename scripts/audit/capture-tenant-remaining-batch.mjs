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

const browser = await chromium.launch({ headless: true });
const result = portalResult();
try {
  const state = await portalLoginState(browser);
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
