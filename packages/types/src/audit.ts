import { z } from 'zod';

// ── Audit Log ──────────────────────────────────────────
export const AUDIT_ACTIONS = [
  'create',
  'update',
  'delete',
  'login',
  'logout',
  'payment_verify',
  'complaint_status_change',
  'tenant_checkout',
  'tenant_transfer',
  'settings_change',
  'notification_send',
  'visitor_approve',
  'export',
  'reconcile',
] as const;

export const auditActionSchema = z.enum(AUDIT_ACTIONS);

export type IAuditAction = z.infer<typeof auditActionSchema>;

export const logExportSchema = z.strictObject({
  resource: z.string().min(1),
  recordCount: z.number().int().min(0).optional(),
  format: z.enum(['csv', 'json']).optional(),
});

export type ILogExportRequest = z.infer<typeof logExportSchema>;

export const auditLogUserRefSchema = z.object({
  _id: z.string(),
  name: z.string(),
  email: z.string(),
  role: z.string(),
});

export type AuditLogUserRef = z.infer<typeof auditLogUserRefSchema>;

export const auditLogRowSchema = z.object({
  _id: z.string(),
  id: z.string().optional(),
  userId: auditLogUserRefSchema.nullable().optional(),
  action: z.string(),
  resource: z.string(),
  resourceId: z.string(),
  details: z.record(z.unknown()).optional(),
  ip: z.string().optional(),
  userAgent: z.string().optional(),
  timestamp: z.string(),
});

export type AuditLogRow = z.infer<typeof auditLogRowSchema>;

export const auditLogsListResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(auditLogRowSchema),
  meta: z.object({
    total: z.number(),
    page: z.number().optional(),
    limit: z.number().optional(),
    totalPages: z.number().optional(),
  }),
});

export type AuditLogsListResponse = z.infer<typeof auditLogsListResponseSchema>;

export interface IAuditLog {
  id: string;
  userId: string;
  action: IAuditAction;
  resource: string;
  resourceId: string;
  details?: Record<string, unknown>;
  ip?: string;
  userAgent?: string;
  timestamp: string;
}
