export const API_KEY_SCOPES = [
  'exports:read',
  'payments:read',
  'payments:write',
  'invoices:read',
  'invoices:write',
  'tenants:read',
  'tenants:write',
  'enquiries:read',
  'enquiries:write',
  'complaints:read',
  'complaints:write',
  'attendance:read',
  'attendance:write',
  'notifications:read',
  'notifications:write',
  'audit:read',
  'webhooks:read',
  'webhooks:write',
] as const;

export type ApiKeyScope = (typeof API_KEY_SCOPES)[number];

export interface IApiKey {
  id: string;
  name: string;
  description?: string;
  prefix: string;
  scopes: ApiKeyScope[];
  createdBy: string;
  rateLimitPerMinute: number;
  expiresAt?: string | null;
  lastUsedAt?: string | null;
  revokedAt?: string | null;
  revokedBy?: string | null;
  rotatedFromId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface IApiKeyCreate {
  name: string;
  description?: string;
  scopes: ApiKeyScope[];
  expiresAt?: string;
  rateLimitPerMinute?: number;
}

export interface IApiKeyCreateResponse extends IApiKey {
  /** Raw API key secret returned exactly once on creation or rotation. */
  secret: string;
}
