import { describe, expect, it } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  isObjectId,
  NON_LINKABLE_RESOURCES,
  resolveAuditDetailKeyHref,
  resolveAuditResourceHref,
} from './auditResourceLinks';

const VALID_ID = '507f1f77bcf86cd799439011';
const UPPER_ID = '507F1F77BCF86CD799439011';

function extractWriteAuditLogResources(source: string): string[] {
  const resources: string[] = [];
  const callRegex = /writeAuditLog\(\s*\{[\s\S]*?\}\s*\)/g;
  for (const match of source.matchAll(callRegex)) {
    const resourceMatch = match[0].match(/\bresource\s*:\s*['"]([a-z0-9_]+)['"]/);
    if (resourceMatch?.[1]) {
      resources.push(resourceMatch[1]);
    }
  }
  return resources;
}

function findUnmappedAuditResources(resources: Iterable<string>): string[] {
  const unmapped: string[] = [];
  for (const resource of resources) {
    if (NON_LINKABLE_RESOURCES.has(resource)) continue;
    if (resolveAuditResourceHref(resource, VALID_ID) === null) {
      unmapped.push(resource);
    }
  }
  return unmapped.sort();
}

describe('isObjectId', () => {
  it('accepts valid 24-character hex ObjectIds', () => {
    expect(isObjectId(VALID_ID)).toBe(true);
    expect(isObjectId(UPPER_ID)).toBe(true);
    expect(isObjectId(`  ${VALID_ID}  `)).toBe(true);
  });

  it('rejects placeholders, short strings, and non-hex values', () => {
    expect(isObjectId('')).toBe(false);
    expect(isObjectId(null)).toBe(false);
    expect(isObjectId(undefined)).toBe(false);
    expect(isObjectId('system')).toBe(false);
    expect(isObjectId('bulk')).toBe(false);
    expect(isObjectId('507f1f77bcf86cd79943901')).toBe(false);
    expect(isObjectId('507f1f77bcf86cd79943901z')).toBe(false);
  });
});

describe('resolveAuditResourceHref', () => {
  it('maps operational resources with valid ObjectIds to admin detail routes', () => {
    expect(resolveAuditResourceHref('tenant', VALID_ID)).toBe(`/tenants/${VALID_ID}`);
    expect(resolveAuditResourceHref('payment', VALID_ID)).toBe(`/payments/${VALID_ID}`);
    expect(resolveAuditResourceHref('invoice', VALID_ID)).toBe(`/invoices/${VALID_ID}`);
    expect(resolveAuditResourceHref('complaint', VALID_ID)).toBe(`/complaints/${VALID_ID}`);
    expect(resolveAuditResourceHref('service', VALID_ID)).toBe(`/services/${VALID_ID}`);
    expect(resolveAuditResourceHref('washing_machine', VALID_ID)).toBe(
      `/washing-machines/${VALID_ID}`,
    );
    expect(resolveAuditResourceHref('notice', VALID_ID)).toBe(`/notices/${VALID_ID}`);
    expect(resolveAuditResourceHref('notification', VALID_ID)).toBe(`/notifications/${VALID_ID}`);
    expect(resolveAuditResourceHref('visitor', VALID_ID)).toBe(`/visitors/${VALID_ID}`);
    expect(resolveAuditResourceHref('asset', VALID_ID)).toBe(`/assets/${VALID_ID}`);
    expect(resolveAuditResourceHref('guardian', VALID_ID)).toBe(`/guardians/${VALID_ID}`);
    expect(resolveAuditResourceHref('room', VALID_ID)).toBe(`/rooms/${VALID_ID}`);
    expect(resolveAuditResourceHref('floor', VALID_ID)).toBe(`/floors/${VALID_ID}`);
    expect(resolveAuditResourceHref('attendance', VALID_ID)).toBe(`/attendance/${VALID_ID}`);
    expect(resolveAuditResourceHref('electricity', VALID_ID)).toBe(`/electricity/${VALID_ID}`);
    expect(resolveAuditResourceHref('leave_application', VALID_ID)).toBe(`/leaves/${VALID_ID}`);
    expect(resolveAuditResourceHref('leave', VALID_ID)).toBe(`/leaves/${VALID_ID}`);
    expect(resolveAuditResourceHref('laundry_slot', VALID_ID)).toBe(`/laundry/${VALID_ID}`);
    expect(resolveAuditResourceHref('meal_feedback', VALID_ID)).toBe(`/meals/${VALID_ID}`);
    expect(resolveAuditResourceHref('menu', VALID_ID)).toBe(`/menus/${VALID_ID}`);
    expect(resolveAuditResourceHref('daily_menu', VALID_ID)).toBe(`/menus/${VALID_ID}`);
    expect(resolveAuditResourceHref('enquiry', VALID_ID)).toBe(`/enquiries/${VALID_ID}`);
  });

  it('maps compliance resources to their parent tenant or attendance detail routes', () => {
    expect(resolveAuditResourceHref('tenant_identity_consent', VALID_ID)).toBe(
      `/tenants/${VALID_ID}`,
    );
    expect(resolveAuditResourceHref('tenant_attendance_location_consent', VALID_ID)).toBe(
      `/tenants/${VALID_ID}`,
    );
    expect(resolveAuditResourceHref('tenant_privacy', VALID_ID)).toBe(`/tenants/${VALID_ID}`);
    expect(resolveAuditResourceHref('attendance_verification', VALID_ID)).toBe(
      `/attendance/${VALID_ID}`,
    );
  });

  it('maps singleton resources to their static admin routes', () => {
    expect(resolveAuditResourceHref('settings', VALID_ID)).toBe('/settings');
    expect(resolveAuditResourceHref('settings', 'app_config')).toBe('/settings');
    expect(resolveAuditResourceHref('settings', '')).toBe('/settings');
    expect(resolveAuditResourceHref('export', 'audit_logs')).toBe('/export');
    expect(resolveAuditResourceHref('export', undefined)).toBe('/export');
  });

  it('returns null for user, auth, unknown resources, and placeholder IDs', () => {
    expect(resolveAuditResourceHref('user', VALID_ID)).toBeNull();
    expect(resolveAuditResourceHref('auth', VALID_ID)).toBeNull();
    expect(resolveAuditResourceHref('unknown_resource', VALID_ID)).toBeNull();
    expect(resolveAuditResourceHref('tenant', 'system')).toBeNull();
    expect(resolveAuditResourceHref('payment', '')).toBeNull();
    expect(resolveAuditResourceHref('floor', null)).toBeNull();
  });
});

describe('resolveAuditDetailKeyHref', () => {
  it('resolves known reference keys when value is a valid ObjectId', () => {
    expect(resolveAuditDetailKeyHref('tenantId', VALID_ID)).toBe(`/tenants/${VALID_ID}`);
    expect(resolveAuditDetailKeyHref('roomId', VALID_ID)).toBe(`/rooms/${VALID_ID}`);
    expect(resolveAuditDetailKeyHref('floorId', VALID_ID)).toBe(`/floors/${VALID_ID}`);
    expect(resolveAuditDetailKeyHref('paymentId', VALID_ID)).toBe(`/payments/${VALID_ID}`);
    expect(resolveAuditDetailKeyHref('invoiceId', VALID_ID)).toBe(`/invoices/${VALID_ID}`);
    expect(resolveAuditDetailKeyHref('toRoomId', VALID_ID)).toBe(`/rooms/${VALID_ID}`);
  });

  it('returns null for unknown keys or non-ObjectId values', () => {
    expect(resolveAuditDetailKeyHref('userId', VALID_ID)).toBeNull();
    expect(resolveAuditDetailKeyHref('tenantId', 'not-an-id')).toBeNull();
    expect(resolveAuditDetailKeyHref('amount', 5000)).toBeNull();
  });
});

describe('API writeAuditLog resource parity', () => {
  it('maps every writeAuditLog resource literal in apps/api/src/routes/ or lists it in NON_LINKABLE_RESOURCES', () => {
    const apiRoutesDir = resolve(import.meta.dir, '../../../api/src/routes');
    const routeFiles = readdirSync(apiRoutesDir).filter((file) => file.endsWith('.ts'));
    const discovered = new Set<string>();

    for (const file of routeFiles) {
      const content = readFileSync(join(apiRoutesDir, file), 'utf8');
      for (const resource of extractWriteAuditLogResources(content)) {
        discovered.add(resource);
      }
    }

    expect(discovered.size).toBeGreaterThanOrEqual(26);
    expect(findUnmappedAuditResources(discovered)).toEqual([]);
  });

  it('fails when an unmapped resource literal is introduced (negative control)', () => {
    const fakeRoute = `
      await writeAuditLog({
        userId: user.sub,
        action: 'update',
        resource: 'unmapped_future_resource',
        resourceId: id,
      });
    `;
    const extracted = extractWriteAuditLogResources(fakeRoute);
    expect(extracted).toEqual(['unmapped_future_resource']);
    expect(findUnmappedAuditResources(extracted)).toEqual(['unmapped_future_resource']);
  });
});
