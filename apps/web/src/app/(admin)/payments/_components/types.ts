import { api } from '@/lib/api';
import {
  tenantDisplayName,
  tenantRoomNumber,
  tenantBedId,
  type PopulatedTenantRef,
} from '@/lib/api-shapes';
import type { VerifyPaymentTarget } from '@/components/admin/VerifyPaymentModal';

export interface PaymentRow {
  _id: string;
  tenantId?: PopulatedTenantRef | string;
  amount: number;
  method: string;
  type: string;
  status: string;
  notes?: string;
  paidAt?: string;
  createdAt: string;
  utrNumber?: string;
  screenshotUrl?: string;
  invoiceNumber?: string;
  invoiceId?: string | { _id?: string; invoiceNumber?: string; month?: string };
}

export interface PaymentMonthSummary {
  month: string;
  collected: number;
  expected: number;
  pending: number;
}

export interface PaymentsListBody {
  success: boolean;
  data: PaymentRow[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export const METHOD_FILTERS = [
  { value: '', label: 'All methods' },
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
  { value: 'bank_transfer', label: 'Bank Transfer' },
  { value: 'other', label: 'Other' },
];

export const TYPE_FILTERS = [
  { value: '', label: 'All types' },
  { value: 'rent', label: 'Rent' },
  { value: 'electricity', label: 'Electricity' },
  { value: 'deposit', label: 'Deposit' },
  { value: 'laundry', label: 'Laundry' },
  { value: 'other', label: 'Other' },
];

export const STATUS_TABS = [
  { key: '', label: 'All' },
  { key: 'pending_verification', label: 'To verify' },
  { key: 'paid', label: 'Paid' },
  { key: 'pending', label: 'Pending' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'cancelled', label: 'Cancelled' },
];

export function fmtMoney(n: number | null | undefined): string {
  if (n == null) return '₹0';
  return `₹${n.toLocaleString('en-IN')}`;
}

export function fmtCompact(n: number): string {
  if (n >= 1_00_000) return `₹${(n / 1_00_000).toFixed(1)}L`;
  if (n >= 1_000) return `₹${Math.round(n / 1_000)}K`;
  return `₹${Math.round(n)}`;
}

export function invoiceNumberOf(row: PaymentRow): string {
  const inv = row.invoiceId;
  if (inv && typeof inv === 'object') return inv.invoiceNumber ?? inv._id ?? '';
  return row.invoiceNumber ?? (inv as string) ?? '';
}

export function summaryMonths(): { thisMonth: string; prevMonth: string } {
  const now = new Date();
  const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const fmt = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  return { thisMonth: fmt(now), prevMonth: fmt(prevDate) };
}

export function toVerifyTarget(row: PaymentRow): VerifyPaymentTarget {
  const inv = row.invoiceId;
  return {
    _id: row._id,
    tenantName: tenantDisplayName(row.tenantId),
    roomNumber: tenantRoomNumber(row.tenantId),
    amount: row.amount,
    utrNumber: row.utrNumber,
    screenshotUrl: row.screenshotUrl,
    paidAt: row.paidAt,
    createdAt: row.createdAt,
    status: row.status,
    invoiceNumber:
      inv && typeof inv === 'object' ? (inv.invoiceNumber ?? undefined) : undefined,
  };
}

export async function exportPaymentsCsv(filters: {
  methodFilter: string;
  typeFilter: string;
  statusFilter: string;
  fromDate: string;
  toDate: string;
}): Promise<void> {
  const params = new URLSearchParams();
  params.set('limit', '1000');
  if (filters.methodFilter) params.set('method', filters.methodFilter);
  if (filters.typeFilter) params.set('type', filters.typeFilter);
  if (filters.statusFilter) params.set('status', filters.statusFilter);
  if (filters.fromDate) params.set('fromDate', filters.fromDate);
  if (filters.toDate) params.set('toDate', filters.toDate);

  const res = await api.get(`payments?${params.toString()}`).json<{
    success: boolean;
    data: PaymentRow[];
  }>();
  const exportRows = res.data ?? [];
  if (exportRows.length === 0) return;

  const headers = [
    'Tenant',
    'Room',
    'Bed',
    'Amount',
    'Method',
    'Type',
    'Status',
    'UTR Number',
    'Invoice',
    'Date',
  ];
  const escapeCsv = (val: unknown) => {
    let str = String(val ?? '');
    if (/^[=+\-@\t\r]/.test(str)) {
      str = `'${str}`;
    }
    return `"${str.replace(/"/g, '""')}"`;
  };
  const rows = exportRows.map((p) => [
    escapeCsv(tenantDisplayName(p.tenantId)),
    escapeCsv(tenantRoomNumber(p.tenantId)),
    escapeCsv(tenantBedId(p.tenantId) || '—'),
    escapeCsv(p.amount),
    escapeCsv(p.method),
    escapeCsv(p.type),
    escapeCsv(p.status),
    escapeCsv(p.utrNumber ?? '—'),
    escapeCsv(invoiceNumberOf(p) || '—'),
    escapeCsv(new Date(p.paidAt || p.createdAt).toISOString().slice(0, 10)),
  ]);
  const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `payments-${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
