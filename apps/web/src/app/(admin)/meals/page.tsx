'use client';

import { useState } from 'react';
import { Plus, Utensils, Download } from 'lucide-react';
import { errorMessage } from '@/lib/query';
import { useApiBodyQuery } from '@/hooks/useApiQuery';
import { useTablePagination } from '@/hooks/useTablePagination';
import { useDeleteAction } from '@/hooks/useDeleteAction';
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { DatePicker } from '@/components/ui/DatePicker';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { Select } from '@/components/ui/Select';
import { StatusBadge, statusToVariant } from '@/components/ui/StatusBadge';
import { TableActions } from '@/components/ui/TableActions';
import { PageHeader } from '@/components/ui/PageHeader';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { EmptyState } from '@/components/ui/EmptyState';
import { FeedbackSummaryStrip } from '@/components/ui/FeedbackSummaryStrip';
import { StarRating } from '@/components/ui/StarRating';
import { useRouter } from 'next/navigation';

interface MealFeedbackRow {
  _id: string;
  tenant?: { user?: { name: string }; room?: { roomNumber: string } };
  mealType: string;
  rating: number;
  comment?: string;
  status: string;
  date?: string;
  createdAt: string;
}

interface MealFeedbackListBody {
  success: boolean;
  data: MealFeedbackRow[];
  meta: { total: number };
}

const MEALS_FEEDBACK_LIST_KEY = ['meals', 'feedback'] as const;

export default function MealsPage() {
  const router = useRouter();
  const { page, perPage, setPage, getPaginationProps } = useTablePagination();
  const [mealFilter, setMealFilter] = useState('');
  const [ratingFilter, setRatingFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const { setDeleteTarget, confirmModalProps } = useDeleteAction<MealFeedbackRow>({
    endpoint: (row) => `meals/${row._id}`,
    invalidateKeys: [MEALS_FEEDBACK_LIST_KEY],
    onSuccess: () => setError(''),
    onError: (msg) => setError(msg),
  });

  const params = new URLSearchParams();
  params.set('page', String(page));
  params.set('limit', String(perPage));
  if (search) params.set('search', search);
  if (mealFilter) params.set('mealType', mealFilter);
  if (ratingFilter) params.set('rating', ratingFilter);
  if (statusFilter) params.set('status', statusFilter);
  if (dateFilter) params.set('date', dateFilter);

  const { data: listBody, isPending: isLoading, error: queryError } =
    useApiBodyQuery<MealFeedbackListBody>(
      [
        ...MEALS_FEEDBACK_LIST_KEY,
        page,
        perPage,
        search,
        mealFilter,
        ratingFilter,
        statusFilter,
        dateFilter,
      ],
      `meals/feedback?${params.toString()}`,
    );
  const fetchErrorMessage = errorMessage(queryError);
  const feedbacks = listBody?.data ?? [];
  const total = listBody?.meta.total ?? 0;

  const handleExportCsv = () => {
    if (feedbacks.length === 0) return;
    const headers = [
      'Tenant Name',
      'Room Number',
      'Meal Type',
      'Date',
      'Rating',
      'Status',
      'Comment',
    ];
    const escapeCsv = (val: unknown) => {
      let str = String(val ?? '');
      if (/^[=+\-@\t\r]/.test(str)) {
        str = `'${str}`;
      }
      return `"${str.replace(/"/g, '""')}"`;
    };
    const rows = feedbacks.map((f) => [
      escapeCsv(f.tenant?.user?.name ?? 'N/A'),
      escapeCsv(f.tenant?.room?.roomNumber ?? 'N/A'),
      escapeCsv(f.mealType),
      escapeCsv(f.date ?? f.createdAt?.slice(0, 10) ?? 'N/A'),
      escapeCsv(f.rating),
      escapeCsv(f.status),
      escapeCsv(f.comment ?? ''),
    ]);
    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `meal-feedback-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const columns: DataTableColumn<MealFeedbackRow>[] = [
    {
      header: 'Tenant',
      accessor: (row) => (
        <span className="font-semibold text-(--color-text-primary)">
          {row.tenant?.user?.name ?? 'N/A'}
        </span>
      ),
    },
    {
      header: 'Room',
      accessor: (row) => row.tenant?.room?.roomNumber ?? 'N/A',
    },
    {
      header: 'Meal',
      accessor: (row) => <span className="capitalize">{row.mealType}</span>,
    },
    {
      header: 'Date',
      accessor: (row) => {
        const dateStr = row.date ?? row.createdAt;
        if (!dateStr) return '—';
        try {
          return new Date(dateStr).toLocaleDateString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          });
        } catch {
          return '—';
        }
      },
    },
    {
      header: 'Rating',
      accessor: (row) => (
        <div className="flex items-center gap-2">
          <StarRating value={row.rating} readonly size="sm" />
          <span className="font-display text-xs font-bold text-(--color-warning-500)">
            {row.rating}/5
          </span>
        </div>
      ),
    },
    {
      header: 'Comment',
      accessor: (row) => (
        <span className="block max-w-[200px] truncate text-xs text-(--color-text-muted)">
          {row.comment ?? '—'}
        </span>
      ),
    },
    {
      header: 'Status',
      accessor: (row) => <StatusBadge variant={statusToVariant(row.status)} label={row.status} />,
    },
    {
      header: 'Actions',
      accessor: (row) => (
        <TableActions
          onView={() => router.push(`/meals/${row._id}`)}
          onEdit={() => router.push(`/meals/${row._id}/edit`)}
          onDelete={() => setDeleteTarget(row)}
        />
      ),
      className: 'w-[130px]',
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Meal Feedback"
        description="Track meal ratings and comments"
        action={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="md"
              onClick={handleExportCsv}
              disabled={feedbacks.length === 0}
            >
              <Download className="h-4 w-4" />
              Export CSV
            </Button>
            <Button onClick={() => router.push('/meals/new')}>
              <Plus className="h-4 w-4" />
              Add Feedback
            </Button>
          </div>
        }
      />
      <ErrorBanner message={fetchErrorMessage || error} />
      <FeedbackSummaryStrip />
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <Input
          placeholder="Search by tenant name..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          className="w-full sm:w-64"
        />
        <DatePicker
          aria-label="Filter by date"
          placeholder="Filter by date..."
          value={dateFilter}
          onChange={(val: string) => {
            setDateFilter(val);
            setPage(1);
          }}
          className="w-full sm:w-[170px]"
        />
        <Select
          options={[
            { value: '', label: 'All Meals' },
            { value: 'breakfast', label: 'Breakfast' },
            { value: 'lunch', label: 'Lunch' },
            { value: 'dinner', label: 'Dinner' },
          ]}
          value={mealFilter}
          onChange={(e) => {
            setMealFilter(e.target.value);
            setPage(1);
          }}
          className="w-full sm:w-[160px]"
        />
        <Select
          options={[
            { value: '', label: 'All Statuses' },
            { value: 'submitted', label: 'Submitted' },
            { value: 'acknowledged', label: 'Acknowledged' },
            { value: 'actioned', label: 'Actioned' },
          ]}
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="w-full sm:w-[180px]"
        />
        <Select
          options={[
            { value: '', label: 'All Ratings' },
            { value: '5', label: '5 Stars' },
            { value: '4', label: '4 Stars' },
            { value: '3', label: '3 Stars' },
            { value: '2', label: '2 Stars' },
            { value: '1', label: '1 Star' },
          ]}
          value={ratingFilter}
          onChange={(e) => {
            setRatingFilter(e.target.value);
            setPage(1);
          }}
          className="w-full sm:w-[160px]"
        />
      </div>
      <DataTable
        columns={columns}
        data={feedbacks}
        keyExtractor={(row: MealFeedbackRow) => row._id}
        isLoading={isLoading}
        onRowClick={(row) => router.push(`/meals/${row._id}`)}
        pagination={getPaginationProps(total)}
        emptyState={
          <EmptyState
            icon={<Utensils className="h-12 w-12" />}
            title="No meal feedback yet"
            description="Submit your first meal feedback to get started"
            action={{ label: 'Add Feedback', onClick: () => router.push('/meals/new') }}
          />
        }
        mobileCardRenderer={(row) => (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-(--color-text-primary)">
                {row.tenant?.user?.name ?? 'N/A'}
              </span>
              <StarRating value={row.rating} readonly size="sm" />
            </div>
            <div className="flex items-center gap-4 text-xs text-(--color-text-muted)">
              <span className="capitalize">{row.mealType}</span>
              {(row.date ?? row.createdAt) && (
                <span>
                  {new Date(row.date ?? row.createdAt).toLocaleDateString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                  })}
                </span>
              )}
              <StatusBadge variant={statusToVariant(row.status)} label={row.status} />
            </div>
            <div className="flex items-center gap-1 pt-1">
              <TableActions
                onView={() => router.push(`/meals/${row._id}`)}
                onEdit={() => router.push(`/meals/${row._id}/edit`)}
                onDelete={() => setDeleteTarget(row)}
              />
            </div>
          </div>
        )}
      />
      <ConfirmModal
        {...confirmModalProps}
        title="Delete Meal Feedback"
        message={`Are you sure you want to delete this feedback? This action cannot be undone.`}
      />
    </div>
  );
}
