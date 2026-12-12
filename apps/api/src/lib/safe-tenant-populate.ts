/**
 * Allow-listed Tenant field projection for non-KYC `.populate()` calls.
 *
 * A Tenant document carries sensitive KYC handles (`documents.*`), identity
 * profile PII (`verificationProfile`), and `emergencyContact`. Populating
 * `tenant` or `tenantId` without an explicit `select` projection ships those
 * fields in operational routes (invoices, payments, attendance, visitors).
 *
 * Keep this list minimal: `_id` is included automatically by Mongoose, along
 * with the display and authorization fields needed by operational consumers.
 */
export const SAFE_TENANT_POPULATE_SELECT = 'userId roomId bedId moveInDate isActive';
