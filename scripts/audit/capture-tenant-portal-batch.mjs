#!/usr/bin/env node
/* Capture the resident portal's primary populated screens against the pinned build. */
import {
  captureBothModes,
  chromium,
  finishPortal,
  portalLoginState,
  portalResult,
} from './portal-edge-lib.mjs';

const sizeTag = process.env.PORTAL_CAPTURE_WIDTH === '390' ? 'phone-' : '';

const routes = [
  ['home', '/tenant'],
  ['room', '/tenant/room'],
  ['attendance', '/tenant/attendance'],
  ['payments', '/tenant/payments'],
  ['complaints', '/tenant/complaints'],
  ['notices', '/tenant/notices'],
  ['laundry', '/tenant/laundry'],
  ['profile', '/tenant/profile'],
];

const browser = await chromium.launch({ headless: true });
const result = portalResult();
try {
  const state = await portalLoginState(browser);
  for (const [slug, path] of routes) {
    try {
      await captureBothModes(browser, state, path, `batch-tenant-${sizeTag}${slug}`);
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
