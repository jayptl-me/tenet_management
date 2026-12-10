import { api } from '@/lib/api';

export interface InvoiceRow {
  _id: string;
  invoiceNumber: string;
  tenantId?: { userId?: { name?: string }; roomId?: { roomNumber?: string } };
  totalAmount: number;
  rentAmount?: number;
  month: string;
  status: string;
  dueDate?: string;
  createdAt: string;
}

export interface SummaryMonth {
  month: string;
  collected: number;
  expected: number;
  pending: number;
}

export interface AgingData {
  buckets: Record<string, { count: number; amount: number }>;
  totalOutstanding: number;
}

export interface TrendPoint {
  month: string;
  collected: number;
  expected: number;
}

export interface BulkPreviewData {
  activeTenantsCount: number;
  alreadyInvoicedCount: number;
  toGenerateCount: number;
  estimatedTotalAmount: number;
}

export interface InvoicesListBody {
  success: boolean;
  data: InvoiceRow[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export const STATUS_TABS = [
  { key: '', label: 'All' },
  { key: 'draft', label: 'Draft' },
  { key: 'sent', label: 'Sent' },
  { key: 'partial', label: 'Partial' },
  { key: 'paid', label: 'Paid' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'cancelled', label: 'Cancelled' },
];

export const AGING_LABELS: Record<string, string> = {
  current: 'Current',
  days1_30: '1-30d',
  days31_60: '31-60d',
  days61_90: '61-90d',
  days90Plus: '90d+',
};

export function fmtMoney(n: number | null | undefined): string {
  if (n == null) return '₹0';
  return `₹${n.toLocaleString('en-IN')}`;
}

export function fmtCompact(n: number): string {
  if (n >= 1_00_000) return `₹${(n / 1_00_000).toFixed(1)}L`;
  if (n >= 1_000) return `₹${Math.round(n / 1_000)}K`;
  return `₹${Math.round(n)}`;
}

export function summaryMonths(): { thisMonth: string; prevMonth: string } {
  const now = new Date();
  const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const fmt = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  return { thisMonth: fmt(now), prevMonth: fmt(prevDate) };
}

function sanitizeCSVValue(val: unknown): string {
  if (val === null || val === undefined) return '""';
  let str = String(val);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export function buildInvoicesListUrl(params: {
  page: number;
  perPage: number;
  statusFilter: string;
  monthFilter: string;
  tenantFilter: string;
  debouncedSearch: string;
}): string {
  const qs = new URLSearchParams();
  qs.set('page', String(params.page));
  qs.set('limit', String(params.perPage));
  if (params.statusFilter) qs.set('status', params.statusFilter);
  if (params.monthFilter) qs.set('month', params.monthFilter);
  if (params.tenantFilter) qs.set('tenantId', params.tenantFilter);
  if (params.debouncedSearch) qs.set('search', params.debouncedSearch);
  return `invoices?${qs.toString()}`;
}

export async function bulkMarkSentInvoices(
  ids: Iterable<string>,
  invoices: InvoiceRow[],
): Promise<{ ok: number; failed: number }> {
  let ok = 0;
  let failed = 0;
  for (const id of ids) {
    const row = invoices.find((inv) => inv._id === id);
    if (!row || row.status !== 'draft') continue;
    try {
      await api.put(`invoices/${id}`, { json: { status: 'sent' } }).json();
      ok += 1;
    } catch {
      failed += 1;
    }
  }
  return { ok, failed };
}

export async function bulkDeleteInvoices(
  ids: Iterable<string>,
): Promise<{ ok: number; failed: number }> {
  let ok = 0;
  let failed = 0;
  for (const id of ids) {
    try {
      await api.delete(`invoices/${id}`).json();
      ok += 1;
    } catch {
      failed += 1;
    }
  }
  return { ok, failed };
}

export async function exportInvoicesCsv(filters: {
  statusFilter: string;
  monthFilter: string;
  tenantFilter: string;
}): Promise<void> {
  const params = new URLSearchParams();
  params.set('limit', '1000');
  if (filters.statusFilter) params.set('status', filters.statusFilter);
  if (filters.monthFilter) params.set('month', filters.monthFilter);
  if (filters.tenantFilter) params.set('tenantId', filters.tenantFilter);

  const res = await api.get(`invoices?${params.toString()}`).json<{
    success: boolean;
    data: InvoiceRow[];
  }>();

  const rows = res.data ?? [];
  const headers = [
    'Invoice #',
    'Tenant',
    'Room',
    'Month',
    'Rent Amount',
    'Total Amount',
    'Status',
    'Created At',
  ];

  const csvLines = [
    headers.map(sanitizeCSVValue).join(','),
    ...rows.map((row) =>
      [
        row.invoiceNumber,
        row.tenantId?.userId?.name ?? '',
        row.tenantId?.roomId?.roomNumber ?? '',
        row.month,
        row.rentAmount ?? 0,
        row.totalAmount ?? 0,
        row.status,
        row.createdAt,
      ]
        .map(sanitizeCSVValue)
        .join(','),
    ),
  ];

  const csvContent = csvLines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `invoices-export-${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
