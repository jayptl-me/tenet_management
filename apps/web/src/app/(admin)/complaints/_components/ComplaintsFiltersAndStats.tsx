'use client';

import {
  Loader2,
  MessageSquareWarning,
  Search,
  AlertCircle,
  Clock,
  CheckCircle2,
  RotateCcw,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { DateRangePicker } from '@/components/ui/DateRangePicker';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { StatCard } from '@/components/ui/StatCard';
import { HeatmapCalendar } from '@/components/ui/HeatmapCalendar';
import { CATEGORY_OPTIONS, PRIORITY_OPTIONS, type ComplaintStats } from './types';

interface ComplaintsFiltersAndStatsProps {
  stats: ComplaintStats | null;
  statusFilter: string;
  categoryFilter: string;
  priorityFilter: string;
  searchFilter: string;
  fromDate: string;
  toDate: string;
  isUpdatingStatus: boolean;
  hasActiveFilters: boolean;
  complaintDensity: Record<string, number>;
  heatmapYear: number;
  heatmapMonth: number;
  onStatusCardClick: (statusKey: string) => void;
  onSearchChange: (val: string) => void;
  onStatusChange: (val: string) => void;
  onCategoryChange: (val: string) => void;
  onPriorityChange: (val: string) => void;
  onFromDateChange: (val: string) => void;
  onToDateChange: (val: string) => void;
  onDayClick: (date: string) => void;
  onClearFilters: () => void;
}

export function ComplaintsFiltersAndStats({
  stats,
  statusFilter,
  categoryFilter,
  priorityFilter,
  searchFilter,
  fromDate,
  toDate,
  isUpdatingStatus,
  hasActiveFilters,
  complaintDensity,
  heatmapYear,
  heatmapMonth,
  onStatusCardClick,
  onSearchChange,
  onStatusChange,
  onCategoryChange,
  onPriorityChange,
  onFromDateChange,
  onToDateChange,
  onDayClick,
  onClearFilters,
}: ComplaintsFiltersAndStatsProps) {
  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Open Tickets"
          value={stats?.byStatus.open ?? 0}
          icon={<AlertCircle className="h-5 w-5" />}
          variant="warning"
          selected={statusFilter === 'open'}
          onClick={() => onStatusCardClick('open')}
        />
        <StatCard
          title="In Progress"
          value={stats?.byStatus.in_progress ?? 0}
          icon={<Clock className="h-5 w-5" />}
          variant="brand"
          selected={statusFilter === 'in_progress'}
          onClick={() => onStatusCardClick('in_progress')}
        />
        <StatCard
          title="Resolved"
          value={stats?.byStatus.resolved ?? 0}
          icon={<CheckCircle2 className="h-5 w-5" />}
          variant="success"
          selected={statusFilter === 'resolved'}
          onClick={() => onStatusCardClick('resolved')}
        />
        <StatCard
          title="Dismissed"
          value={stats?.byStatus.dismissed ?? 0}
          icon={<MessageSquareWarning className="h-5 w-5" />}
          variant="default"
          selected={statusFilter === 'dismissed'}
          onClick={() => onStatusCardClick('dismissed')}
        />
      </div>

      {stats && Object.keys(stats.byCategory).length > 0 && (
        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Filter by category"
        >
          <span className="text-xs font-bold tracking-wider text-(--color-text-muted) uppercase">
            By category:
          </span>
          {Object.entries(stats.byCategory)
            .sort(([, a], [, b]) => b - a)
            .slice(0, 8)
            .map(([cat, count]) => {
              const active = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onCategoryChange(active ? '' : cat)}
                  className={
                    active
                      ? 'rounded-full border border-(--color-brand-500) bg-(--color-brand-500) px-3 py-1 text-xs font-bold text-(--color-on-brand) shadow-(--shadow-xs)'
                      : 'rounded-full border border-(--border-color) bg-(--color-card-bg) px-3 py-1 text-xs font-semibold text-(--color-text-secondary) hover:border-(--color-brand-300)'
                  }
                >
                  {cat.replace(/_/g, ' ')} · {count}
                </button>
              );
            })}
        </div>
      )}

      {isUpdatingStatus && (
        <div className="flex items-center gap-2 rounded-lg border-[length:var(--bw-strong)] border-(--color-brand-500) bg-(--color-brand-100) p-3 text-sm font-semibold text-(--color-brand-800)">
          <Loader2 className="h-4 w-4 animate-spin" />
          Updating complaint status...
        </div>
      )}

      <div className="flex flex-col gap-3 rounded-(--radius-lg) border border-(--border-color) bg-(--color-card-bg) p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative min-w-[220px] flex-1">
            <Input
              placeholder="Search title, description, or tenant..."
              value={searchFilter}
              onChange={(e) => onSearchChange(e.target.value)}
              leftIcon={<Search className="h-4 w-4 text-(--color-text-muted)" />}
              aria-label="Search complaints"
            />
          </div>

          <Select
            options={[
              { value: '', label: 'All Statuses' },
              { value: 'open', label: 'Open' },
              { value: 'in_progress', label: 'In Progress' },
              { value: 'resolved', label: 'Resolved' },
              { value: 'dismissed', label: 'Dismissed' },
            ]}
            value={statusFilter}
            onChange={(e) => onStatusChange(e.target.value)}
            className="sm:w-[160px]"
            aria-label="Filter by status"
          />

          <Select
            options={CATEGORY_OPTIONS}
            value={categoryFilter}
            onChange={(e) => onCategoryChange(e.target.value)}
            className="sm:w-[180px]"
            aria-label="Filter by category"
          />

          <Select
            options={PRIORITY_OPTIONS}
            value={priorityFilter}
            onChange={(e) => onPriorityChange(e.target.value)}
            className="sm:w-[150px]"
            aria-label="Filter by priority"
          />
          <DateRangePicker
            compact
            fromDate={fromDate}
            toDate={toDate}
            onFromChange={onFromDateChange}
            onToChange={onToDateChange}
            className="sm:w-[320px] sm:shrink-0"
          />
        </div>

        {hasActiveFilters && (
          <Button
            variant="muted"
            size="sm"
            onClick={onClearFilters}
            className="self-end sm:self-center"
            aria-label="Clear all active filters"
          >
            <RotateCcw className="mr-1 h-3.5 w-3.5" />
            Reset
          </Button>
        )}
      </div>

      <div className="rounded-(--radius-lg) border border-(--border-color) bg-(--color-card-bg) p-4 shadow-sm">
        <div className="mb-2">
          <h3 className="font-display text-sm font-bold text-(--color-text-primary)">
            Complaint density
          </h3>
          <p className="text-xs text-(--color-text-muted)">
            Filings per day from the loaded results. Select a day to filter the list.
          </p>
        </div>
        <div className="flex justify-center">
          <HeatmapCalendar
            data={complaintDensity}
            year={heatmapYear}
            month={heatmapMonth}
            colorScale="danger"
            size={14}
            onDayClick={onDayClick}
          />
        </div>
      </div>
    </>
  );
}
