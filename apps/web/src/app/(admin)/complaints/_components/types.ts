import { api } from '@/lib/api';
import type { QuickResolveTarget } from '@/components/admin/QuickResolveModal';

export interface ComplaintRow {
  _id: string;
  tenant?: {
    user?: { name: string };
    bedId?: string | null;
    room?: { roomNumber: string; floor?: { label?: string } | null };
  };
  title: string;
  description: string;
  priority: string;
  status: string;
  category: string;
  adminNotes?: string;
  resolvedAt?: string | null;
  createdAt: string;
}

export interface ComplaintStats {
  byStatus: Record<string, number>;
  byCategory: Record<string, number>;
}

export type ViewMode = 'table' | 'kanban';

export interface ComplaintsListBody {
  success: boolean;
  data: ComplaintRow[];
  meta: { total: number };
}

export const EMPTY_COMPLAINTS: ComplaintRow[] = [];

export const KANBAN_STATUSES = ['open', 'in_progress', 'resolved', 'dismissed'] as const;

export const kanbanMeta: Record<string, { label: string; color: string }> = {
  open: {
    label: 'Open',
    color: 'border-l-(--color-brand-500) bg-(--color-brand-50)',
  },
  in_progress: {
    label: 'In Progress',
    color: 'border-l-(--color-warning-500) bg-(--color-warning-50)',
  },
  resolved: {
    label: 'Resolved',
    color: 'border-l-(--color-success-500) bg-(--color-success-50)',
  },
  dismissed: {
    label: 'Dismissed',
    color: 'border-l-(--color-surface-400) bg-(--color-field-bg)',
  },
};

export const CATEGORY_OPTIONS = [
  { value: '', label: 'All Categories' },
  { value: 'wifi', label: 'Wi-Fi' },
  { value: 'water', label: 'Water' },
  { value: 'electricity', label: 'Electricity' },
  { value: 'food_quality', label: 'Food Quality' },
  { value: 'cleaning_room', label: 'Cleaning (Room)' },
  { value: 'cleaning_washroom', label: 'Cleaning (Washroom)' },
  { value: 'washing_machine', label: 'Washing Machine' },
  { value: 'fridge', label: 'Fridge' },
  { value: 'lights', label: 'Lights' },
  { value: 'noise', label: 'Noise' },
  { value: 'other', label: 'Other' },
];

export const PRIORITY_OPTIONS = [
  { value: '', label: 'All Priorities' },
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'urgent', label: 'Urgent' },
];

export function readUrlDates(params: URLSearchParams): { fromDate: string; toDate: string } {
  const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);
  const dateParam = params.get('date') ?? '';
  const fromParam = params.get('fromDate') ?? '';
  const toParam = params.get('toDate') ?? '';

  if (isDate(dateParam)) {
    return { fromDate: dateParam, toDate: dateParam };
  }
  if (isDate(fromParam)) {
    return { fromDate: fromParam, toDate: isDate(toParam) ? toParam : fromParam };
  }
  if (isDate(toParam)) {
    return { fromDate: '', toDate: toParam };
  }
  return { fromDate: '', toDate: '' };
}

export function buildComplaintDensity(complaints: ComplaintRow[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const complaint of complaints) {
    if (!complaint.createdAt) continue;
    const filed = new Date(complaint.createdAt);
    if (Number.isNaN(filed.getTime())) continue;
    const key = `${filed.getFullYear()}-${String(filed.getMonth() + 1).padStart(2, '0')}-${String(filed.getDate()).padStart(2, '0')}`;
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

export function resolveHeatmapMonth(
  fromDate: string,
  toDate: string,
): { heatmapYear: number; heatmapMonth: number } {
  const focus = /^\d{4}-\d{2}-\d{2}$/.test(fromDate)
    ? fromDate
    : /^\d{4}-\d{2}-\d{2}$/.test(toDate)
      ? toDate
      : '';
  if (focus) {
    const parsedYear = Number(focus.slice(0, 4));
    const parsedMonth = Number(focus.slice(5, 7)) - 1;
    if (!Number.isNaN(parsedYear) && parsedMonth >= 0 && parsedMonth <= 11) {
      return { heatmapYear: parsedYear, heatmapMonth: parsedMonth };
    }
  }
  const now = new Date();
  return { heatmapYear: now.getFullYear(), heatmapMonth: now.getMonth() };
}

export function toQuickResolveTarget(row: ComplaintRow): QuickResolveTarget {
  return {
    _id: row._id,
    title: row.title,
    tenantName: row.tenant?.user?.name,
    roomNumber: row.tenant?.room?.roomNumber,
    category: row.category,
    priority: row.priority,
    status: row.status,
    adminNotes: row.adminNotes,
  };
}

function sanitizeCSVValue(val: unknown): string {
  if (val === null || val === undefined) return '""';
  let str = String(val);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export async function exportComplaintsCsv(filters: {
  searchFilter: string;
  statusFilter: string;
  categoryFilter: string;
  priorityFilter: string;
}): Promise<void> {
  const params = new URLSearchParams();
  params.set('limit', '500');
  if (filters.searchFilter.trim()) params.set('search', filters.searchFilter.trim());
  if (filters.statusFilter) params.set('status', filters.statusFilter);
  if (filters.categoryFilter) params.set('category', filters.categoryFilter);
  if (filters.priorityFilter) params.set('priority', filters.priorityFilter);

  const res = await api.get(`complaints?${params.toString()}`).json<{
    success: boolean;
    data: ComplaintRow[];
  }>();

  const rows = res.data ?? [];
  const headers = [
    'ID',
    'Title',
    'Tenant',
    'Room',
    'Bed',
    'Floor',
    'Category',
    'Priority',
    'Status',
    'Admin Notes',
    'Created At',
    'Resolved At',
  ];

  const csvLines = [
    headers.map(sanitizeCSVValue).join(','),
    ...rows.map((row) =>
      [
        row._id,
        row.title,
        row.tenant?.user?.name ?? '',
        row.tenant?.room?.roomNumber ?? '',
        row.tenant?.bedId ?? '',
        row.tenant?.room?.floor?.label ?? '',
        row.category,
        row.priority,
        row.status,
        row.adminNotes ?? '',
        row.createdAt,
        row.resolvedAt ?? '',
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
  link.setAttribute(
    'download',
    `complaints-export-${new Date().toISOString().slice(0, 10)}.csv`,
  );
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
