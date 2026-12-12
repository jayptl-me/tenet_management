// ── Export ─────────────────────────────────────────────
export type IExportFormat = 'csv' | 'json';

export type ExportProfile = 'full' | 'summary';

export type ExportResource =
  | 'tenants'
  | 'payments'
  | 'invoices'
  | 'complaints'
  | 'enquiries'
  | 'visitors'
  | 'attendance'
  | 'electricity'
  | 'assets'
  | 'leaves'
  | 'floors'
  | 'rooms'
  | 'guardians'
  | 'notices'
  | 'menus'
  | 'laundry-slots'
  | 'washing-machines'
  | 'audit-logs'
  | 'meals'
  | 'notifications';

export const EXPORT_RESOURCES: readonly ExportResource[] = [
  'tenants',
  'payments',
  'invoices',
  'complaints',
  'enquiries',
  'visitors',
  'attendance',
  'electricity',
  'assets',
  'leaves',
  'floors',
  'rooms',
  'guardians',
  'notices',
  'menus',
  'laundry-slots',
  'washing-machines',
  'audit-logs',
  'meals',
  'notifications',
] as const;

export interface IExportRequest {
  resource: ExportResource;
  format: IExportFormat;
  filters?: Record<string, string>;
}

export interface IExportLogPayload {
  resource: ExportResource;
  recordCount?: number;
  format?: IExportFormat;
}
