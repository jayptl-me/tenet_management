'use client';

import { Users, IndianRupee, AlertTriangle, Wifi, PhoneCall } from 'lucide-react';
import { motion } from 'motion/react';
import { StatCard } from '@/components/ui/StatCard';
import { Sparkline } from '@/components/ui/Sparkline';
import { AttentionRequiredBanner } from '@/components/admin/AttentionRequiredBanner';
import { fadeScaleIn } from '@/lib/animations';
import { chartTokens } from '@/lib/chart-theme';
import type { DashboardStats } from './types';

interface DashboardKpiZoneProps {
  stats: DashboardStats;
  totalBeds: number;
  vacantBeds: number;
  occupancyRate: number;
  occupancySparkline: number[];
  hasRevenueTarget: boolean;
  collectionRate: number;
  momDelta: number | null;
  totalComplaints: number;
  activeComplaints: number;
  resolvedRate: number;
  serviceTotal: number;
  serviceHealthPct: number;
  newEnquiriesThisWeek: number;
  agingOpenComplaints: number;
  onNavigate: (href: string) => void;
}

export function DashboardKpiZone({
  stats,
  totalBeds,
  vacantBeds,
  occupancyRate,
  occupancySparkline,
  hasRevenueTarget,
  collectionRate,
  momDelta,
  totalComplaints,
  activeComplaints,
  resolvedRate,
  serviceTotal,
  serviceHealthPct,
  newEnquiriesThisWeek,
  agingOpenComplaints,
  onNavigate,
}: DashboardKpiZoneProps) {
  return (
    <section aria-label="Executive Key Performance Indicators" className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <motion.div variants={fadeScaleIn} className="h-full">
          <StatCard
            title="Bed Occupancy"
            value={`${stats.occupancy.occupiedBeds} / ${totalBeds}`}
            subtitle={`${vacantBeds} vacant beds available`}
            icon={<Users />}
            tone="brand"
            progress={{
              value: stats.occupancy.occupiedBeds,
              max: totalBeds || 1,
              color: occupancyRate >= 80 ? 'var(--color-success-500)' : 'var(--color-brand-500)',
              label: 'Fill rate',
            }}
            trend={
              totalBeds === 0
                ? { value: '0%', direction: 'neutral', label: 'occupied' }
                : {
                    value: `${occupancyRate}%`,
                    direction: occupancyRate >= 80 ? 'up' : 'down',
                    label: 'occupied',
                  }
            }
            onClick={() => onNavigate('/tenants')}
          >
            <div className="mt-1 w-full">
              <Sparkline
                data={occupancySparkline}
                width="100%"
                height={22}
                color={chartTokens.brand}
              />
            </div>
          </StatCard>
        </motion.div>

        <motion.div variants={fadeScaleIn} className="h-full">
          <StatCard
            title="Monthly Revenue"
            value={`₹${stats.revenue.collected.toLocaleString('en-IN')}`}
            subtitle={
              hasRevenueTarget
                ? `Target: ₹${stats.revenue.expected.toLocaleString('en-IN')}`
                : 'No billed invoices this month'
            }
            icon={<IndianRupee />}
            tone="success"
            progress={
              hasRevenueTarget
                ? {
                    value: stats.revenue.collected,
                    max: stats.revenue.expected || 1,
                    color:
                      collectionRate >= 80
                        ? 'var(--color-success-500)'
                        : 'var(--color-warning-500)',
                    label: 'Collection goal',
                  }
                : undefined
            }
            trend={
              hasRevenueTarget
                ? {
                    value: `${collectionRate}%`,
                    direction: collectionRate >= 80 ? 'up' : 'down',
                    label: 'of target',
                  }
                : undefined
            }
            delta={
              momDelta != null
                ? {
                    value: `${momDelta >= 0 ? '+' : ''}${momDelta}%`,
                    direction: momDelta >= 0 ? 'up' : 'down',
                    label: 'vs last mo',
                  }
                : undefined
            }
            onClick={() => onNavigate('/payments')}
          />
        </motion.div>

        <motion.div variants={fadeScaleIn} className="h-full">
          <StatCard
            title="Active Complaints"
            value={activeComplaints}
            subtitle={`${stats.complaints.open} open · ${stats.complaints.inProgress} in progress`}
            icon={<AlertTriangle />}
            tone={activeComplaints > 0 ? 'warning' : 'success'}
            trend={
              totalComplaints === 0
                ? { value: '0', direction: 'neutral', label: 'logged' }
                : {
                    value: `${resolvedRate}%`,
                    direction: resolvedRate >= 70 ? 'up' : 'down',
                    label: 'resolved',
                  }
            }
            onClick={() => onNavigate('/complaints?status=open')}
          />
        </motion.div>

        <motion.div variants={fadeScaleIn} className="h-full">
          <StatCard
            title="Service Health"
            value={`${stats.services.operational} / ${serviceTotal}`}
            subtitle={`${stats.services.operational} up · ${stats.services.degraded} degraded · ${stats.services.down} down`}
            icon={<Wifi />}
            tone={
              stats.services.down > 0
                ? 'danger'
                : stats.services.degraded > 0
                  ? 'warning'
                  : 'success'
            }
            trend={
              serviceTotal === 0
                ? { value: '100%', direction: 'neutral', label: 'operational' }
                : {
                    value: `${serviceHealthPct}%`,
                    direction: serviceHealthPct >= 90 ? 'up' : 'down',
                    label: 'healthy',
                  }
            }
            onClick={() => onNavigate('/services')}
          />
        </motion.div>

        <motion.div variants={fadeScaleIn} className="h-full">
          <StatCard
            title="Lead Pipeline"
            value={stats.enquiries.pending}
            subtitle={`${stats.enquiries.contacted ?? 0} contacted · ${newEnquiriesThisWeek} this week`}
            icon={<PhoneCall />}
            tone="brand"
            trend={{
              value: `+${newEnquiriesThisWeek}`,
              direction: newEnquiriesThisWeek > 0 ? 'up' : 'neutral',
              label: 'this week',
            }}
            onClick={() => onNavigate('/enquiries?status=new')}
          />
        </motion.div>
      </div>

      <motion.div variants={fadeScaleIn}>
        <AttentionRequiredBanner
          pendingVerificationsCount={stats.pendingVerifications ?? 0}
          agingComplaintsCount={agingOpenComplaints}
          issuesServicesCount={stats.services.down + stats.services.degraded}
          newEnquiriesCount={stats.enquiries.pending}
          onNavigate={onNavigate}
        />
      </motion.div>
    </section>
  );
}
