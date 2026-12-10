'use client';

import { Users, IndianRupee, CreditCard } from 'lucide-react';
import { motion } from 'motion/react';
import { RoomBedHeatmap } from '@/components/ui/RoomBedHeatmap';
import { LineChart } from '@/components/ui/LineChart';
import { FunnelChart } from '@/components/ui/FunnelChart';
import { Surface } from '@/components/ui/Surface';
import { fadeScaleIn } from '@/lib/animations';
import { chartTokens } from '@/lib/chart-theme';
import {
  FUNNEL_COLORS,
  FUNNEL_ORDER,
  PanelEmpty,
  SectionHeader,
  type DashboardStats,
} from './types';

interface DashboardCapacityAndFinanceProps {
  stats: DashboardStats;
  totalBeds: number;
  occupancyRate: number;
  momDelta: number | null;
  onNavigate: (href: string) => void;
}

export function DashboardCapacityAndFinance({
  stats,
  totalBeds,
  occupancyRate,
  momDelta,
  onNavigate,
}: DashboardCapacityAndFinanceProps) {
  const revenueChartData = stats.revenueHistory.map((r) => ({
    collected: r.collected,
    expected: r.expected,
  }));
  const revenueLabels = stats.revenueHistory.map((r) => {
    const [y, m] = r.month.split('-');
    return new Date(Number(y), Number(m) - 1).toLocaleDateString('en-IN', { month: 'short' });
  });

  const paymentFunnelStages = FUNNEL_ORDER.filter(
    (key) => (stats.paymentFunnel?.[key]?.count ?? 0) > 0,
  ).map((key) => {
    const stage = FUNNEL_COLORS[key];
    return {
      label: key.charAt(0).toUpperCase() + key.slice(1),
      value: stats.paymentFunnel?.[key]?.count ?? 0,
      color: stage?.color ?? chartTokens.barSecondary,
      ink: stage?.ink,
    };
  });

  return (
    <>
      <section aria-label="Building Space & Capacity Command" className="space-y-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <motion.div variants={fadeScaleIn} className="lg:col-span-2">
            <Surface as="div" variant="card" padding="md" className="h-full">
              <SectionHeader
                title="Building Floor & Bed Heatmap"
                subtitle="Live interactive floor occupancy matrix with bed availability and tenant tooltips"
                actionLabel="Manage Rooms"
                onAction={() => onNavigate('/rooms')}
              />
              <RoomBedHeatmap rooms={stats.roomOccupancyMatrix ?? []} />
            </Surface>
          </motion.div>

          <motion.div variants={fadeScaleIn}>
            <Surface as="div" variant="card" padding="md" className="flex h-full flex-col">
              <SectionHeader
                title="Occupancy Trajectory"
                subtitle="Last 6 months — filled vs capacity"
                actionLabel="View Tenants"
                onAction={() => onNavigate('/tenants')}
              />
              {!stats.occupancyHistory || stats.occupancyHistory.length === 0 ? (
                <PanelEmpty
                  icon={<Users className="h-10 w-10" />}
                  title="No occupancy history yet"
                  description={
                    totalBeds === 0
                      ? 'Real-time snapshot: no beds tracked yet'
                      : `Real-time snapshot: ${stats.occupancy.occupiedBeds} of ${totalBeds} beds filled`
                  }
                />
              ) : (
                <div className="flex flex-1 flex-col justify-between">
                  <LineChart
                    data={stats.occupancyHistory.map((p) => ({
                      occupied: p.occupied,
                      total: p.total,
                    }))}
                    labels={stats.occupancyHistory.map((p) => {
                      const [y, m] = p.month.split('-');
                      return new Date(Number(y), Number(m) - 1).toLocaleDateString('en-IN', {
                        month: 'short',
                      });
                    })}
                    height={200}
                    lines={[
                      { key: 'occupied', color: chartTokens.brand, label: 'Occupied' },
                      { key: 'total', color: chartTokens.barSecondary, label: 'Capacity' },
                    ]}
                    showGrid
                    showLegend
                  />
                  <div className="text-12 mt-4 flex items-center justify-between border-t border-(--border-color)/60 pt-3 font-medium text-(--color-text-muted)">
                    <span>Current rate</span>
                    <span className="font-bold text-(--color-text-primary)">
                      {occupancyRate}% ({stats.occupancy.occupiedBeds} of {totalBeds} beds)
                    </span>
                  </div>
                </div>
              )}
            </Surface>
          </motion.div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <motion.div variants={fadeScaleIn} className="lg:col-span-2">
          <Surface as="div" variant="card" padding="md" className="h-full">
            <SectionHeader
              title="Revenue Velocity"
              subtitle={
                momDelta != null
                  ? `Last 6 months collected vs billed · ${momDelta >= 0 ? '+' : ''}${momDelta}% MoM`
                  : 'Last 6 months collected vs billed'
              }
              actionLabel="View Payments"
              onAction={() => onNavigate('/payments')}
            />
            {stats.revenueHistory.length === 0 ? (
              <PanelEmpty
                icon={<IndianRupee className="h-10 w-10" />}
                title="No revenue data yet"
                description="Collection history will appear once payments are recorded."
              />
            ) : (
              <LineChart
                data={revenueChartData}
                labels={revenueLabels}
                height={220}
                lines={[
                  { key: 'collected', color: chartTokens.brand, label: 'Collected' },
                  { key: 'expected', color: chartTokens.barSecondary, label: 'Expected' },
                ]}
                showGrid
                showLegend
                isCurrency
              />
            )}
          </Surface>
        </motion.div>

        <motion.div variants={fadeScaleIn}>
          <Surface as="div" variant="card" padding="md" className="h-full">
            <SectionHeader
              title="Invoicing Pipeline"
              subtitle="Current billing cycle status breakdown"
              actionLabel="View Invoices"
              onAction={() => onNavigate('/invoices')}
            />
            {paymentFunnelStages.length === 0 ? (
              <PanelEmpty
                icon={<CreditCard className="h-10 w-10" />}
                title="No invoices this month"
                action={{ label: 'Create Invoice', onClick: () => onNavigate('/invoices/new') }}
              />
            ) : (
              <FunnelChart
                stages={paymentFunnelStages}
                maxWidth={100}
                barHeight={26}
                barGap={8}
              />
            )}
          </Surface>
        </motion.div>
      </div>
    </>
  );
}
