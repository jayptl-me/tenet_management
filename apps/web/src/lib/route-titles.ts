export const SITE_TITLE = 'Tenet PG Management';
export const TITLE_SUFFIX = ` | ${SITE_TITLE}`;
export const ERROR_DOCUMENT_TITLE = `Page Load Error${TITLE_SUFFIX}`;

export const MONGO_ID_RE = /^[a-f\d]{24}$/i;
const EMBEDDED_MONGO_ID_RE = /\b[a-f\d]{24}\b/i;
const EMAIL_RE = /\b[^\s@]+@[^\s@]+\.[^\s@]+\b/;
const AADHAAR_RE = /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/;
const PHONE_RE = /(?:\+91[\s-]?[6-9]\d{9}\b|\b[6-9]\d{9}\b|\+\d{1,3}[\s-]?\d{7,14}\b)/;

/**
 * Shared URL path segment -> human-readable label map.
 * Used by both Breadcrumbs and route-level document titles so they never drift.
 */
export const ROUTE_SEGMENT_LABELS: Record<string, string> = {
  dashboard: 'Dashboard',
  tenants: 'Tenants',
  rooms: 'Rooms',
  floors: 'Floors',
  payments: 'Payments',
  invoices: 'Invoices',
  electricity: 'Electricity',
  laundry: 'Laundry',
  'washing-machines': 'Washing Machines',
  meals: 'Meals',
  menus: 'Menus',
  services: 'Services',
  complaints: 'Complaints',
  enquiries: 'Enquiries',
  notices: 'Notices',
  notifications: 'Notifications',
  visitors: 'Visitors',
  guardians: 'Guardians',
  leaves: 'Leaves',
  attendance: 'Attendance',
  assets: 'Assets',
  export: 'Export',
  'audit-logs': 'Audit trail',
  settings: 'Settings',
  new: 'New',
  edit: 'Edit',
};

/**
 * Parent resource segment -> singular label for breadcrumbs on ObjectId segments
 * and CRUD route titles.
 */
export const RESOURCE_SINGULAR_LABELS: Record<string, string> = {
  tenants: 'Tenant',
  rooms: 'Room',
  floors: 'Floor',
  payments: 'Payment',
  invoices: 'Invoice',
  electricity: 'Electricity Bill',
  laundry: 'Laundry Slot',
  'washing-machines': 'Washing Machine',
  meals: 'Meal',
  menus: 'Menu',
  services: 'Service',
  complaints: 'Complaint',
  enquiries: 'Enquiry',
  notices: 'Notice',
  notifications: 'Notification',
  visitors: 'Visitor',
  guardians: 'Guardian',
  leaves: 'Leave',
  attendance: 'Attendance Record',
  assets: 'Asset',
};

/**
 * Shorter singular labels for Breadcrumbs on ObjectId segments where a compact
 * trail label is preferred.
 */
export const BREADCRUMB_DETAIL_LABELS: Record<string, string> = {
  ...RESOURCE_SINGULAR_LABELS,
  electricity: 'Bill',
  laundry: 'Slot',
  attendance: 'Record',
};

/**
 * Static route path -> concise page-first title (without site suffix).
 */
export const STATIC_ROUTE_TITLES: Record<string, string> = {
  '/': 'Home',
  '/login': 'Sign In',
  '/reset-password': 'Reset Password',
  '/crash-capture': 'Crash Capture',
  '/dashboard': 'Dashboard',
  '/audit-logs': 'Audit trail',
  '/export': 'Data Export',
  '/settings': 'Settings',
};

function titleCaseSegment(segment: string): string {
  return segment
    .split('-')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

/**
 * Resolves a single URL segment for Breadcrumbs without leaking raw MongoDB ObjectIds.
 */
export function getSegmentLabel(segment: string, parentSegment?: string): string {
  if (ROUTE_SEGMENT_LABELS[segment]) {
    return ROUTE_SEGMENT_LABELS[segment];
  }
  if (MONGO_ID_RE.test(segment)) {
    return (parentSegment && BREADCRUMB_DETAIL_LABELS[parentSegment]) || 'Details';
  }
  return titleCaseSegment(segment);
}

/**
 * Formats a page-first topic with the canonical root site suffix.
 */
export function formatDocumentTitle(pageTitle: string): string {
  const normalized = pageTitle.replace(/\s+/g, ' ').trim();
  if (!normalized || normalized.toLowerCase() === SITE_TITLE.toLowerCase()) {
    return `Home${TITLE_SUFFIX}`;
  }
  if (normalized.endsWith(TITLE_SUFFIX)) {
    return normalized;
  }
  return `${normalized}${TITLE_SUFFIX}`;
}

/**
 * Validates and normalizes a dynamic page heading before placing it in `document.title`.
 * Returns `null` if the string is empty, contains a raw 24-char MongoDB ObjectId, or
 * contains sensitive resident PII (email, phone number, Aadhaar number).
 */
export function sanitizeDocumentTitle(rawTitle: string | null | undefined): string | null {
  if (!rawTitle) return null;
  const normalized = rawTitle.replace(/\s+/g, ' ').trim();
  if (!normalized) return null;
  if (normalized.toLowerCase() === SITE_TITLE.toLowerCase()) return null;
  if (MONGO_ID_RE.test(normalized) || EMBEDDED_MONGO_ID_RE.test(normalized)) return null;
  if (EMAIL_RE.test(normalized) || AADHAAR_RE.test(normalized) || PHONE_RE.test(normalized)) {
    return null;
  }
  return normalized;
}

/**
 * Resolves any pathname to a concise, page-first title (without site suffix).
 * Never exposes raw 24-character MongoDB ObjectIds and never returns an empty string.
 */
export function resolveRouteTitle(pathname: string | null | undefined): string {
  const rawPath = (pathname ?? '/').split('?')[0].split('#')[0];
  const segments = rawPath.split('/').filter(Boolean);
  const normalizedPath = segments.length === 0 ? '/' : `/${segments.join('/')}`;

  if (STATIC_ROUTE_TITLES[normalizedPath]) {
    return STATIC_ROUTE_TITLES[normalizedPath];
  }

  const [section, second, third] = segments;

  if (section && RESOURCE_SINGULAR_LABELS[section]) {
    const singular = RESOURCE_SINGULAR_LABELS[section];
    const plural = ROUTE_SEGMENT_LABELS[section] ?? titleCaseSegment(section);

    if (segments.length === 1) {
      return plural;
    }
    if (second === 'new') {
      return `New ${singular}`;
    }
    if (third === 'edit') {
      return `Edit ${singular}`;
    }
    return `${singular} Details`;
  }

  if (section && ROUTE_SEGMENT_LABELS[section]) {
    return ROUTE_SEGMENT_LABELS[section];
  }

  const safeSegments = segments
    .filter((segment) => !MONGO_ID_RE.test(segment))
    .map((segment) => ROUTE_SEGMENT_LABELS[segment] ?? titleCaseSegment(segment));

  if (safeSegments.length > 0) {
    return safeSegments[safeSegments.length - 1];
  }

  return 'Page Details';
}

/**
 * Resolves any pathname to its full WCAG 2.2 SC 2.4.2 compliant `document.title`.
 */
export function resolveDocumentTitle(pathname: string | null | undefined): string {
  return formatDocumentTitle(resolveRouteTitle(pathname));
}
