import { execSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const AUDIT_DIR = dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = resolve(AUDIT_DIR, '../..');

export const DEFAULT_WEB_PORT = 3000;
export const DEFAULT_PORTAL_PORT = 8080;
export const DEFAULT_API_PORT = 8000;

export const DEFAULT_WEB_URL = `http://localhost:${DEFAULT_WEB_PORT}`;
export const DEFAULT_PORTAL_URL = `http://localhost:${DEFAULT_PORTAL_PORT}`;
export const DEFAULT_API_URL = `http://localhost:${DEFAULT_API_PORT}/api/v1`;

function runGit(args) {
  try {
    return execSync(`git ${args}`, {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return '';
  }
}

export function getGitSha() {
  return runGit('rev-parse HEAD') || 'unknown';
}

export function getShortGitSha() {
  return runGit('rev-parse --short HEAD') || 'nogit';
}

export function getSourceSha() {
  return (
    runGit('log -1 --format=%H -- apps/web/src mobile/lib apps/api/src packages') || getGitSha()
  );
}

export function getCurrentDateStamp(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getDefaultCaptureDir(date = new Date()) {
  return `docs/audit/captures/${getCurrentDateStamp(date)}-${getShortGitSha()}`;
}

export function parsePortFromUrl(rawUrl, fallbackPort) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.port) return Number(parsed.port);
    return parsed.protocol === 'https:' ? 443 : 80;
  } catch {
    return fallbackPort;
  }
}

export const VALID_SURFACE_NAMES = ['admin', 'portal', 'web', 'all'];

export function normalizeSurfaces(raw) {
  if (raw === undefined || raw === null || raw === '') return ['admin', 'portal'];
  const list = (Array.isArray(raw) ? raw : String(raw).split(','))
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  if (list.length === 0) return ['admin', 'portal'];
  const invalid = list.filter((item) => !VALID_SURFACE_NAMES.includes(item));
  if (invalid.length > 0) {
    throw new Error(
      `Invalid surface "${invalid.join(', ')}". Allowed values: ${VALID_SURFACE_NAMES.join(', ')}.`,
    );
  }
  if (list.includes('all')) return ['admin', 'portal'];
  const normalized = list.map((item) => (item === 'web' ? 'admin' : item));
  return [...new Set(normalized)];
}

export function resolveAuditConfig(overrides = {}, env = process.env) {
  const apiBaseUrl = overrides.apiUrl || env.API_BASE_URL || DEFAULT_API_URL;
  const webBaseUrl = overrides.webUrl || env.WEB_BASE_URL || DEFAULT_WEB_URL;
  const portalBaseUrl = overrides.portalUrl || env.PORTAL_BASE_URL || DEFAULT_PORTAL_URL;
  const captureDir = overrides.captureDir || env.CAPTURE_DIR || getDefaultCaptureDir();
  const receiptDir = overrides.receiptDir || env.RECEIPT_DIR || captureDir;
  const captureSha = overrides.captureSha || env.CAPTURE_SHA || getGitSha();
  const surfaces = normalizeSurfaces(overrides.surface || env.SURFACES || 'admin,portal');

  return {
    apiBaseUrl,
    webBaseUrl,
    portalBaseUrl,
    captureDir,
    receiptDir,
    captureSha,
    shortSha: captureSha === 'unknown' ? getShortGitSha() : captureSha.slice(0, 7),
    webPort: parsePortFromUrl(webBaseUrl, DEFAULT_WEB_PORT),
    portalPort: parsePortFromUrl(portalBaseUrl, DEFAULT_PORTAL_PORT),
    apiPort: parsePortFromUrl(apiBaseUrl, DEFAULT_API_PORT),
    surfaces,
  };
}

export function buildAuditEnv(config, baseEnv = process.env) {
  return {
    ...baseEnv,
    API_BASE_URL: config.apiBaseUrl,
    WEB_BASE_URL: config.webBaseUrl,
    PORTAL_BASE_URL: config.portalBaseUrl,
    CAPTURE_DIR: config.captureDir,
    RECEIPT_DIR: config.receiptDir,
    CAPTURE_SHA: config.captureSha,
    SURFACES: config.surfaces.join(','),
  };
}
