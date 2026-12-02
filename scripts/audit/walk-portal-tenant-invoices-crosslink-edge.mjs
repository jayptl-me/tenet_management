#!/usr/bin/env node
import {
  chromium,
  portalResult,
  check,
  portalLoginState,
  captureBothModes,
  openPortal,
  finishPortal,
} from './portal-edge-lib.mjs';
const result = portalResult();
const browser = await chromium.launch({ headless: true });
const state = await portalLoginState(browser);
const id = '6b0eef436451557b52b3e369';
const path = `/tenant/invoices/${id}`;
await captureBothModes(browser, state, path, 'portal-tenant-invoices-crosslink-success');
{
  const { context, page } = await openPortal(browser, state, 'light', path);
  await page
    .locator('flt-semantics[role="button"]', { hasText: 'Pay / Submit UTR' })
    .first()
    .click({ force: true });
  await page.waitForTimeout(1800);
  check(
    result,
    'tenant-invoice-pay-crosslink',
    page.url().includes('#/tenant/payments') && page.url().includes(`invoiceId=${id}`),
    page.url(),
  );
  await context.close();
}
{
  const { context, page } = await openPortal(browser, state, 'light', path);
  check(
    result,
    'tenant-invoice-pdf-action-present',
    (await page.locator('flt-semantics[role="button"]', { hasText: 'Download PDF' }).count()) > 0,
    await page
      .locator('flt-semantics[role="button"]')
      .evaluateAll((xs) => xs.map((x) => x.textContent))
      .then((x) => x.join(',')),
  );
  await context.close();
}
await finishPortal(browser, result, 'portalTenantInvoicesCrosslinkEdgeWalk');
