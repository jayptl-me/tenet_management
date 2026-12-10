'use client';

import { CheckCircle2, ShieldCheck, IndianRupee } from 'lucide-react';
import { StatCard } from '@/components/ui/StatCard';
import { StatusTabs } from '@/components/ui/StatusTabs';
import {
  STATUS_TABS,
  fmtCompact,
  fmtMoney,
  type PaymentMonthSummary,
} from './types';

interface PaymentsMetricsStripProps {
  summary: PaymentMonthSummary | undefined;
  prevSummary: PaymentMonthSummary | undefined;
  statusCounts: Record<string, number>;
  statusFilter: string;
  onStatusChange: (status: string) => void;
}

function delta(
  cur: number,
  prev: number | undefined,
): { percent: number | null; label: string } {
  if (prev == null || prev === 0) return { percent: null, label: 'no prior month' };
  const pct = ((cur - prev) / prev) * 100;
  return { percent: pct, label: `vs ${fmtCompact(prev)} last month` };
}

export function PaymentsMetricsStrip({
  summary,
  prevSummary,
  statusCounts,
  statusFilter,
  onStatusChange,
}: PaymentsMetricsStripProps) {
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
          title={`Pending · ${summary?.month ?? 'This Month'}`}
          value={fmtMoney(summary?.pending ?? 0)}
          subtitle={
            summary && summary.expected > 0
              ? `${Math.max(0, Math.round((1 - summary.collected / summary.expected) * 100))}% uncollected`
              : undefined
          }
          tone={(summary?.pending ?? 0) > 0 ? 'warning' : 'success'}
          icon={<IndianRupee />}
        />
        <StatCard
          title="Awaiting Verification"
          value={statusCounts.pending_verification ?? 0}
          subtitle="Click to filter to verify queue"
          tone={(statusCounts.pending_verification ?? 0) > 0 ? 'danger' : 'default'}
          icon={<ShieldCheck />}
          onClick={() => onStatusChange('pending_verification')}
        />
      </div>

      <StatusTabs
        tabs={STATUS_TABS.map((s) => ({
          key: s.key,
          label: s.label,
          count: statusCounts[s.key || 'all'] ?? null,
          tone:
            s.key === 'pending_verification'
              ? 'danger'
              : s.key === 'paid'
                ? 'success'
                : s.key === 'overdue'
                  ? 'danger'
                  : 'default',
        }))}
        active={statusFilter}
        onChange={onStatusChange}
      />
    </>
  );
}
