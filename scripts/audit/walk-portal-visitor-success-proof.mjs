#!/usr/bin/env node
import {
  chromium,
  portalResult,
  check,
  capturePortal,
  finishPortal,
  openPortal,
  portalLoginState,
  semantics,
} from './portal-edge-lib.mjs';

const API = 'http://localhost:8000/api/v1';
async function api(path, token) {
  const login = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'rahul@example.com', password: 'password123' }),
  }).then((r) => r.json());
  const auth = token ?? login.data?.accessToken;
  const res = await fetch(`${API}/${path}`, {
    headers: { authorization: `Bearer ${auth}` },
  }).then((r) => r.json());
  return { data: res.data, token: auth };
}
async function createVisitor(token, name, phone) {
  await fetch(`${API}/visitors`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({
      visitorName: name,
      visitorPhone: phone,
      purpose: 'Family visit',
      expectedArrival: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
    }),
  });
}
const result = portalResult();
const browser = await chromium.launch({ headless: true });
const state = await portalLoginState(browser);
const login = await fetch(`${API}/auth/login`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email: 'rahul@example.com', password: 'password123' }),
}).then((r) => r.json());
const token = login.data?.accessToken;
const seedNames = [
  ['Asha Verma', '+919876501101'],
  ['Rohan Iyer', '+919876501102'],
  ['Priya Nair', '+919876501103'],
  ['Arjun Bhatt', '+919876501104'],
  ['Meena Kulkarni', '+919876501105'],
  ['Vikram Rao', '+919876501106'],
  ['Ananya Sen', '+919876501107'],
  ['Dev Patel', '+919876501108'],
  ['Isha Menon', '+919876501109'],
  ['Riya Kapoor', '+919876501110'],
];
const existing = ((await api('visitors/my', token)).data ?? []).map((x) => x.visitorName);
for (const [name, phone] of seedNames) {
  if (!existing.includes(name)) await createVisitor(token, name, phone);
}
const created = [];
for (const [mode, name, phone] of [
  ['light', 'Nisha Rao', '9876501234'],
  ['dark', 'Kabir Malhotra', '9876501235'],
]) {
  const { context, page } = await openPortal(browser, state, mode, '/visitor/register');
  await page.mouse.click(495, 136);
  await page.keyboard.type(name, { delay: 6 });
  await page.mouse.click(495, 196);
  await page.keyboard.type(phone, { delay: 6 });
  await page.mouse.click(495, 256);
  await page.keyboard.type('Family visit', { delay: 6 });
  await capturePortal(page, 'portal-visitor-register-create-filled', mode);
  await page.mouse.click(790, 376);
  await page.waitForTimeout(4300);
  const text = await semantics(page);
  const id = new URL(page.url()).hash.split('id=')[1];
  check(
    result,
    `visitor-register-create-success-${mode}`,
    page.url().includes('/visitor/status?id=') && text.includes('DIGITAL VISITOR PASS'),
    `${page.url()} ${text.slice(0, 700)}`,
  );
  await capturePortal(page, 'portal-visitor-register-create-success', mode);
  await capturePortal(page, 'portal-visitor-status-detail-success', mode);
  if (id) created.push({ id, name });
  await context.close();
}
const rows = (await api('visitors/my')).data ?? [];
for (const row of created) {
  check(
    result,
    `visitor-create-server-truth-${row.name}`,
    rows.some((x) => String(x._id ?? x.id) === row.id && x.visitorName === row.name),
    row.id,
  );
}
for (const mode of ['light', 'dark']) {
  const { context, page } = await openPortal(browser, state, mode, '/visitor');
  const text = await semantics(page);
  check(
    result,
    `visitor-home-list-success-${mode}`,
    text.includes('My visitors') && created.some((row) => text.includes(row.name)),
    text.slice(0, 1200),
  );
  await capturePortal(page, 'portal-visitor-home-list-success', mode);
  await context.close();
}
await finishPortal(browser, result, 'portalVisitorSuccessProofWalk');
