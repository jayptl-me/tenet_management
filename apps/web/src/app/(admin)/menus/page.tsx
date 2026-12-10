'use client';

import { useState } from 'react';
import { Plus, ClipboardList, List, CalendarRange, Download } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { parseApiError } from '@/lib/errorParser';
import { errorMessage } from '@/lib/query';
import { useApiBodyQuery } from '@/hooks/useApiQuery';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { Select } from '@/components/ui/Select';
import { StatusBadge, statusToVariant } from '@/components/ui/StatusBadge';
import { TableActions } from '@/components/ui/TableActions';
import { PageHeader } from '@/components/ui/PageHeader';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { EmptyState } from '@/components/ui/EmptyState';
import { WeekMenuPlanner } from '@/components/ui/WeekMenuPlanner';
import type { StatusVariant } from '@pg/types';
import { useRouter } from 'next/navigation';

interface MenuItem {
  name?: string;
}

interface MenuRow {
  _id: string;
  date: string;
  dayOfWeek?: string;
  isActive: boolean;
  createdAt: string;
  meals?: {
    breakfast?: MenuItem[];
    lunch?: MenuItem[];
    snacks?: MenuItem[];
    dinner?: MenuItem[];
  };
}

/**
 * Derives a status label and badge variant from the menu date.
 * Past menus (date < today) get a neutral "Past" badge instead of
 * the misleading "Draft" label. Today = "Active", future = "Scheduled".
 */
function localTodayYmd(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getMenuStatusInfo(date: string): { label: string; variant: StatusVariant } {
  const today = localTodayYmd();
  if (date < today) return { label: 'Past', variant: statusToVariant('past') };
  if (date === today) return { label: 'Active', variant: statusToVariant('active') };
  return { label: 'Scheduled', variant: 'info' };
}

interface MenusListBody {
  success: boolean;
  data: MenuRow[];
  meta: { total: number };
}

const MENUS_LIST_KEY = ['menus', 'list'] as const;

export default function MenusPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [error, setError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<MenuRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [view, setView] = useState<'list' | 'week'>('list');

  const debouncedSearch = useDebouncedValue(search, {
    onDebounce: () => setPage(1),
  });

  const params = new URLSearchParams();
  params.set('page', String(page));
  params.set('limit', String(perPage));
  if (debouncedSearch) params.set('search', debouncedSearch);
  if (statusFilter) params.set('isActive', statusFilter);

  const {
    data: listBody,
    isPending: isLoading,
    isFetching,
    error: queryError,
  } = useApiBodyQuery<MenusListBody>(
    [...MENUS_LIST_KEY, page, perPage, debouncedSearch, statusFilter],
    `menus?${params.toString()}`,
  );
  const fetchErrorMessage = errorMessage(queryError);
  const menus = listBody?.data ?? [];
  const total = listBody?.meta.total ?? 0;

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`menus/${deleteTarget._id}`).json();
      setDeleteTarget(null);
      setError('');
      await queryClient.invalidateQueries({ queryKey: MENUS_LIST_KEY });
    } catch (err) {
      setError((await parseApiError(err)).message);
    } finally {
      setDeleting(false);
    }
  };

  const handleExportCsv = () => {
    if (menus.length === 0) return;
    const headers = [
      'Date',
      'Day of Week',
      'Status',
      'Breakfast',
      'Lunch',
      'Snacks',
      'Dinner',
      'Total Items',
    ];
    const escapeCsv = (val: unknown) => {
      let str = String(val ?? '');
      if (/^[=+\-@\t\r]/.test(str)) {
        str = `'${str}`;
      }
      return `"${str.replace(/"/g, '""')}"`;
    };
    const itemNames = (items?: Array<{ name?: string }>) =>
      (items ?? [])
        .map((i) => i.name ?? '')
        .filter(Boolean)
        .join('; ');
    const rows = menus.map((m) => {
      const statusInfo = getMenuStatusInfo(m.date);
      const day = new Date(m.date).toLocaleDateString('en-IN', { weekday: 'long' });
      const breakfast = itemNames(m.meals?.breakfast);
      const lunch = itemNames(m.meals?.lunch);
      const snacks = itemNames(m.meals?.snacks);
      const dinner = itemNames(m.meals?.dinner);
      const total =
        (m.meals?.breakfast?.length ?? 0) +
        (m.meals?.lunch?.length ?? 0) +
        (m.meals?.snacks?.length ?? 0) +
        (m.meals?.dinner?.length ?? 0);
      return [
        escapeCsv(m.date),
        escapeCsv(day),
        escapeCsv(statusInfo.label),
        escapeCsv(breakfast),
        escapeCsv(lunch),
        escapeCsv(snacks),
        escapeCsv(dinner),
        escapeCsv(total),
      ];
    });
    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `menus-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const columns: DataTableColumn<MenuRow>[] = [
    {
      header: 'Date',
      accessor: (row) => (
        <span className="font-semibold text-(--color-text-primary)">
          {new Date(row.date).toLocaleDateString('en-IN', {
            weekday: 'long',
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          })}
        </span>
      ),
    },
    {
      header: 'Day',
      accessor: (row) =>
        row.dayOfWeek ?? new Date(row.date).toLocaleDateString('en-IN', { weekday: 'long' }),
    },
    {
      header: 'Status',
      accessor: (row) => {
        const info = getMenuStatusInfo(row.date);
        return <StatusBadge variant={info.variant} label={info.label} />;
      },
    },
    {
      header: 'Actions',
      accessor: (row) => {
        const isPast = row.date.slice(0, 10) < localTodayYmd();
        return (
          <TableActions
            onView={() => router.push(`/menus/${row._id}`)}
            showEdit={!isPast}
            onEdit={() => router.push(`/menus/${row._id}/edit`)}
            onDelete={() => setDeleteTarget(row)}
          />
        );
      },
      className: 'w-[130px]',
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Daily Menus"
        description="Plan daily meals for tenants"
        action={
          <div className="flex items-center gap-2">
            <div className="flex items-center rounded-(--radius-md) border border-(--border-color) bg-(--color-card-bg) p-0.5">
              <button
                type="button"
                onClick={() => setView('list')}
                className={`flex items-center gap-1.5 rounded-(--radius-sm) px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  view === 'list'
                    ? 'bg-(--color-brand-100) text-(--color-brand-700)'
                    : 'text-(--color-text-muted) hover:text-(--color-text-secondary)'
                }`}
              >
                <List className="h-3.5 w-3.5" /> List
              </button>
              <button
                type="button"
                onClick={() => setView('week')}
                className={`flex items-center gap-1.5 rounded-(--radius-sm) px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  view === 'week'
                    ? 'bg-(--color-brand-100) text-(--color-brand-700)'
                    : 'text-(--color-text-muted) hover:text-(--color-text-secondary)'
                }`}
              >
                <CalendarRange className="h-3.5 w-3.5" /> Week
              </button>
            </div>
            <Button
              variant="outline"
              size="md"
              onClick={handleExportCsv}
              disabled={menus.length === 0}
            >
              <Download className="h-4 w-4" />
              Export CSV
            </Button>
            <Button onClick={() => router.push('/menus/new')}>
              <Plus className="h-4 w-4" /> Create Menu
            </Button>
          </div>
        }
      />
      <ErrorBanner message={fetchErrorMessage || error} />
      {view === 'week' ? (
        <WeekMenuPlanner
          onDayClick={(date, menu) =>
            router.push(menu?._id ? `/menus/${menu._id}` : `/menus/new?date=${date}`)
          }
        />
      ) : (
        <>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Input
              placeholder="Search by date..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="max-w-xs"
            />
            <Select
              options={[
                { value: '', label: 'All Status' },
                { value: 'true', label: 'Active & Upcoming' },
                { value: 'false', label: 'Past' },
              ]}
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="max-w-[160px]"
            />
          </div>
          <DataTable
            columns={columns}
            data={menus}
            keyExtractor={(row: MenuRow) => row._id}
            isLoading={isLoading}
            isRefreshing={isFetching && !isLoading}
            onRowClick={(row) => router.push(`/menus/${row._id}`)}
            pagination={{
              page,
              perPage,
              total,
              onPageChange: setPage,
              onPerPageChange: (pp) => {
                setPerPage(pp);
                setPage(1);
              },
            }}
            emptyState={
              <EmptyState
                icon={<ClipboardList className="h-12 w-12" />}
                title="No menus yet"
                description="Create your first daily menu to get started"
                action={{ label: 'Create Menu', onClick: () => router.push('/menus/new') }}
              />
            }
            mobileCardRenderer={(row) => (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-(--color-text-primary)">
                    {new Date(row.date).toLocaleDateString('en-IN', {
                      weekday: 'long',
                      day: '2-digit',
                      month: 'short',
                    })}
                  </span>
                  {(() => {
                    const info = getMenuStatusInfo(row.date);
                    return <StatusBadge variant={info.variant} label={info.label} />;
                  })()}
                </div>
                <div className="flex items-center gap-1 pt-1">
                  <TableActions
                    onView={() => router.push(`/menus/${row._id}`)}
                    showEdit={row.date.slice(0, 10) >= localTodayYmd()}
                    onEdit={() => router.push(`/menus/${row._id}/edit`)}
                    onDelete={() => setDeleteTarget(row)}
                  />
                </div>
              </div>
            )}
          />
          <ConfirmModal
            open={!!deleteTarget}
            title="Delete Menu"
            message={`Are you sure you want to delete this menu? This action cannot be undone.`}
            loading={deleting}
            onConfirm={handleDelete}
            onCancel={() => setDeleteTarget(null)}
          />
        </>
      )}
    </div>
  );
}
