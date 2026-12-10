'use client';

import { TrendingUp, IndianRupee, CheckCircle2, Clock, TriangleAlert } from 'lucide-react';
import { clsx } from 'clsx';
import { StatCard } from '@/components/ui/StatCard';
import { StatusTabs } from '@/components/ui/StatusTabs';
import { AgingBars, type AgingBucket } from '@/components/ui/AgingBars';
import { LineChart } from '@/components/ui/LineChart';
import { surfaceCardClass } from '@/lib/field-styles';
import {
  AGING_LABELS,
  STATUS_TABS,
  fmtCompact,
  fmtMoney,
  type AgingData,
  type SummaryMonth,
  type TrendPoint,
} from './types';

interface InvoicesAnalyticsSectionProps {
  summary: SummaryMonth | undefined;
  prevSummary: SummaryMonth | undefined;
  aging: AgingData | null;
  agingLoading: boolean;
  trend: TrendPoint[];
  trendLoading: boolean;
  statusCounts: Record<string, number>;
  statusFilter: string;
  total: number;
  onStatusChange: (key: string) => void;
  onAgingSelect: (bucket: AgingBucket) => void;
}

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function delta(
  cur: number,
  prev: number | undefined,
): { percent: number | null; label: string } {
  if (prev == null || prev === 0) return { percent: null, label: 'no prior month' };
  const pct = ((cur - prev) / prev) * 100;
  return { percent: pct, label: `vs ${fmtCompact(prev)} last month` };
}

export function InvoicesAnalyticsSection({
  summary,
  prevSummary,
  aging,
  agingLoading,
  trend,
  trendLoading,
  statusCounts,
  statusFilter,
  total,
  onStatusChange,
  onAgingSelect,
}: InvoicesAnalyticsSectionProps) {
  const agingBuckets: AgingBucket[] = aging
    ? Object.entries(AGING_LABELS).map(([key, label]) => ({
        key,
        label,
        count: aging.buckets[key]?.count ?? 0,
        amount: aging.buckets[key]?.amount ?? 0,
      }))
    : [];

  const openInvoicesCount = agingBuckets.reduce((s, b) => s + b.count, 0);

  const trendData = trend.map((t) => ({ collected: t.collected, expected: t.expected }));
  const trendLabels = trend.map((t) => {
    const [, m] = t.month.split('-');
    return MONTH_NAMES[Number(m) - 1] ?? t.month;
  });

  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title={`Collected · ${summary?.month ?? 'This Month'}`}
          value={fmtMoney(summary?.collected ?? 0)}
          delta={
            summary
              ? {
                  value: delta(summary.collected, prevSummary?.collected).label,
                  direction:
                    (summary.collected ?? 0) >= (prevSummary?.collected ?? 0) ? 'up' : 'down',
                  label: '',
                }
              : undefined
          }
          tone="success"
          icon={<CheckCircle2 />}
        />
        <StatCard
          title={`Expected · ${summary?.month ?? 'This Month'}`}
          value={fmtMoney(summary?.expected ?? 0)}
          delta={
            summary
              ? {
                  value: delta(summary.expected, prevSummary?.expected).label,
                  direction:
                    (summary.expected ?? 0) >= (prevSummary?.expected ?? 0) ? 'up' : 'down',
                  label: '',
                }
              : undefined
          }
          tone="brand"
          icon={<IndianRupee />}
        />
        <StatCard
          title="Outstanding Balance"
          value={agingLoading ? '—' : fmtMoney(aging?.totalOutstanding ?? 0)}
          subtitle={agingLoading ? undefined : `${openInvoicesCount} open invoice(s)`}
          tone="warning"
          icon={<TriangleAlert />}
        />
        <StatCard
          title={`Pending · ${summary?.month ?? 'This Month'}`}
          value={fmtMoney(summary?.pending ?? 0)}
          subtitle={
            summary && summary.expected > 0
              ? `${Math.max(0, Math.round((1 - summary.collected / summary.expected) * 100))}% uncollected`
              : undefined
          }
          tone={(summary?.pending ?? 0) > 0 ? 'danger' : 'success'}
          icon={<Clock />}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <AgingBars
            buckets={agingBuckets}
            totalOutstanding={aging?.totalOutstanding ?? 0}
            isLoading={agingLoading}
            onSelect={onAgingSelect}
          />
        </div>
        <div className={clsx(surfaceCardClass, 'p-5 lg:col-span-2')}>
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-bold tracking-tight text-(--color-text-primary)">
                <TrendingUp className="mr-1.5 inline h-4 w-4 text-(--color-brand-500)" />
                Collection trend
              </h3>
              <p className="mt-0.5 text-xs text-(--color-text-muted)">
                Collected vs expected, last 6 months
              </p>
            </div>
          </div>
          <div className="mt-4">
            {trendLoading ? (
              <div className="flex h-[160px] items-center justify-center text-xs font-medium text-(--color-text-muted)">
                Loading trend...
              </div>
            ) : (
              <LineChart
                data={trendData}
                labels={trendLabels}
                lines={[
                  { key: 'collected', color: 'var(--color-success-500)', label: 'Collected' },
                  { key: 'expected', color: 'var(--color-brand-500)', label: 'Expected' },
                ]}
                height={150}
                isCurrency
                showLegend
              />
            )}
          </div>
        </div>
      </div>

      <StatusTabs
        tabs={STATUS_TABS.map((t) => ({
          key: t.key,
          label: t.label,
          count: statusCounts[t.key || 'all'] ?? (t.key === '' ? total : undefined),
        }))}
        active={statusFilter}
        onChange={onStatusChange}
      />
    </>
  );
}
