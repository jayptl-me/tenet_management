/** Query key for a tenant's dues summary (`GET /tenants/:id/dues`). */
export const TENANT_DUES_KEY = (tenantId: string) => ['tenants', tenantId, 'dues'] as const;

/** Query key for one invoice's money state (`GET /invoices/:id`). */
export const INVOICE_MONEY_KEY = (invoiceId: string) => ['invoices', invoiceId, 'money'] as const;
