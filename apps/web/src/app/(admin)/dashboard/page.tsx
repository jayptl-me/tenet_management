'use client';

import { useState, useCallback } from 'react';
import { RotateCw, Plus } from 'lucide-react';
import { motion } from 'motion/react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { clsx } from 'clsx';
import { errorMessage } from '@/lib/query';
import { useApiQuery } from '@/hooks/useApiQuery';
import { useSSE } from '@/hooks/useSSE';
import { Button } from '@/components/ui/Button';
import { DashboardSkeleton } from '@/components/ui/Skeleton';
import { PageHeader } from '@/components/ui/PageHeader';
import { ErrorState } from '@/components/ui/ErrorState';
import { staggerContainerFast } from '@/lib/animations';
import { getDaysAgo, type DashboardStats } from './_components/types';
import { DashboardKpiZone } from './_components/DashboardKpiZone';
import { DashboardCapacityAndFinance } from './_components/DashboardCapacityAndFinance';
import { DashboardOperationsGrid } from './_components/DashboardOperationsGrid';

const DASHBOARD_STATS_KEY = ['dashboard', 'stats'] as const;

export default function DashboardPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [isRefreshing, setIsRefreshing] = useState(false);

  const {
    data: stats,
    isPending: isLoading,
    error: queryError,
    dataUpdatedAt,
  } = useApiQuery<DashboardStats>(DASHBOARD_STATS_KEY, 'dashboard/stats');
  const queryErrorMessage = errorMessage(queryError);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await queryClient.invalidateQueries({ queryKey: DASHBOARD_STATS_KEY });
    } finally {
      setIsRefreshing(false);
    }
  };

  useSSE(
    useCallback(
      (event: string) => {
        if (
          event === 'payment_received' ||
          event === 'payment_verified' ||
          event === 'new_complaint' ||
          event === 'complaint_updated' ||
          event === 'service_update' ||
          event === 'new_enquiry' ||
          event === 'tenant_checkin' ||
          event === 'tenant_checkout' ||
          event === 'notification_created' ||
          event === 'meal_feedback_submitted' ||
          event === 'emergency_alert'
        ) {
          void queryClient.invalidateQueries({ queryKey: DASHBOARD_STATS_KEY });
        }
      },
      [queryClient],
    ),
  );

  if (isLoading) return <DashboardSkeleton />;

  if (!stats) {
    return (
      <ErrorState
        title={queryErrorMessage || 'Failed to load dashboard'}
        description="We could not load your operational metrics. Check your connection and try again."
        onRetry={() => window.location.reload()}
      />
    );
  }

  const lastUpdated = new Date(dataUpdatedAt).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const totalComplaints =
    stats.complaints.open +
    stats.complaints.inProgress +
    stats.complaints.resolved +
    stats.complaints.dismissed;
  const activeComplaints = stats.complaints.open + stats.complaints.inProgress;
  const resolvedRate =
    totalComplaints > 0 ? Math.round((stats.complaints.resolved / totalComplaints) * 100) : 0;
  const hasRevenueTarget = stats.revenue.expected > 0;
  const collectionRate = hasRevenueTarget
    ? Math.round((stats.revenue.collected / stats.revenue.expected) * 100)
    : 0;
  const serviceTotal = stats.services.operational + stats.services.degraded + stats.services.down;
  const serviceHealthPct =
    serviceTotal > 0 ? Math.round((stats.services.operational / serviceTotal) * 100) : 0;
  const totalBeds = stats.occupancy.totalBeds ?? 0;
  const vacantBeds = Math.max(totalBeds - stats.occupancy.occupiedBeds, 0);
  const occupancyRate =
    totalBeds > 0 ? Math.round((stats.occupancy.occupiedBeds / totalBeds) * 100) : 0;
  const newEnquiriesThisWeek = stats.enquiries.newThisWeek ?? 0;

  const agingOpenComplaints = stats.recent.complaints.filter(
    (c) => (c.status === 'open' || c.status === 'in_progress') && getDaysAgo(c.createdAt) >= 3,
  ).length;

  const momRevenueHistory = stats.revenueHistory;
  const thisMonthCollected =
    momRevenueHistory.length > 0 ? momRevenueHistory[momRevenueHistory.length - 1].collected : 0;
  const lastMonthCollected =
    momRevenueHistory.length > 1 ? momRevenueHistory[momRevenueHistory.length - 2].collected : 0;
  const momDelta =
    lastMonthCollected > 0
      ? Math.round(((thisMonthCollected - lastMonthCollected) / lastMonthCollected) * 100)
      : null;

  const occupancySparkline =
    (stats.occupancyHistory?.length ?? 0) > 0
      ? stats.occupancyHistory!.map((r) => r.occupied)
      : [stats.occupancy.occupiedBeds];

  const todayLabel = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const navigate = (href: string) => router.push(href);

  return (
    <motion.div
      variants={staggerContainerFast}
      initial="hidden"
      animate="visible"
      className="space-y-7"
    >
      <PageHeader
        title="Dashboard"
        description={`${todayLabel}${lastUpdated ? ` · Updated ${lastUpdated}` : ''}`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" disabled={isRefreshing} onClick={handleRefresh}>
              <RotateCw className={clsx('h-3.5 w-3.5', isRefreshing && 'animate-spin')} />
              <span>Refresh</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/payments/new')}
              className="hidden sm:inline-flex"
            >
              <Plus className="mr-1 h-3.5 w-3.5" />
              Record Payment
            </Button>
            <Button variant="outline" size="sm" onClick={() => navigate('/complaints/new')}>
              New Complaint
            </Button>
          </div>
        }
      />

      <DashboardKpiZone
        stats={stats}
        totalBeds={totalBeds}
        vacantBeds={vacantBeds}
        occupancyRate={occupancyRate}
        occupancySparkline={occupancySparkline}
        hasRevenueTarget={hasRevenueTarget}
        collectionRate={collectionRate}
        momDelta={momDelta}
        totalComplaints={totalComplaints}
        activeComplaints={activeComplaints}
        resolvedRate={resolvedRate}
        serviceTotal={serviceTotal}
        serviceHealthPct={serviceHealthPct}
        newEnquiriesThisWeek={newEnquiriesThisWeek}
        agingOpenComplaints={agingOpenComplaints}
        onNavigate={navigate}
      />

      <section aria-label="Financial Velocity & Service Operations" className="space-y-6">
        <DashboardCapacityAndFinance
          stats={stats}
          totalBeds={totalBeds}
          occupancyRate={occupancyRate}
          momDelta={momDelta}
          onNavigate={navigate}
        />

        <DashboardOperationsGrid
          stats={stats}
          totalComplaints={totalComplaints}
          activeComplaints={activeComplaints}
          resolvedRate={resolvedRate}
          serviceTotal={serviceTotal}
          serviceHealthPct={serviceHealthPct}
          onNavigate={navigate}
        />
      </section>
    </motion.div>
  );
}
