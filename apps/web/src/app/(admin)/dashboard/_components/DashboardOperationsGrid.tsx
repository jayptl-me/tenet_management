'use client';

import {
  BedDouble,
  CreditCard,
  AlertTriangle,
  PhoneCall,
  Users,
  CheckCircle2,
  Wifi,
  ArrowRight,
  UtensilsCrossed,
} from 'lucide-react';
import { motion } from 'motion/react';
import { clsx } from 'clsx';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ComplaintCategoryMatrix } from '@/components/ui/ComplaintCategoryMatrix';
import { MealFeedbackLedger } from '@/components/ui/MealFeedbackLedger';
import { ComplaintResolutionHub } from '@/components/ui/ComplaintResolutionHub';
import { HeatmapCalendar } from '@/components/ui/HeatmapCalendar';
import { Timeline } from '@/components/ui/Timeline';
import { GaugeChart } from '@/components/ui/GaugeChart';
import { Surface } from '@/components/ui/Surface';
import { fadeScaleIn } from '@/lib/animations';
import { surfaceNestedClass } from '@/lib/field-styles';
import {
  STATUS_PRIORITY,
  complaintStatusMeta,
  formatDate,
  getDaysAgo,
  PanelEmpty,
  SectionHeader,
  type DashboardStats,
} from './types';

interface DashboardOperationsGridProps {
  stats: DashboardStats;
  totalComplaints: number;
  activeComplaints: number;
  resolvedRate: number;
  serviceTotal: number;
  serviceHealthPct: number;
  onNavigate: (href: string) => void;
}

export function DashboardOperationsGrid({
  stats,
  totalComplaints,
  activeComplaints,
  resolvedRate,
  serviceTotal,
  serviceHealthPct,
  onNavigate,
}: DashboardOperationsGridProps) {
  const sortedComplaints = [...stats.recent.complaints].sort(
    (a, b) => (STATUS_PRIORITY[a.status] ?? 99) - (STATUS_PRIORITY[b.status] ?? 99),
  );

  const mealAvg = {
    breakfast:
      stats.mealFeedbackTrend.length > 0
        ? Math.round(
            (stats.mealFeedbackTrend.reduce((s, d) => s + d.breakfast, 0) /
              stats.mealFeedbackTrend.length) *
              10,
          ) / 10
        : 0,
    lunch:
      stats.mealFeedbackTrend.length > 0
        ? Math.round(
            (stats.mealFeedbackTrend.reduce((s, d) => s + d.lunch, 0) /
              stats.mealFeedbackTrend.length) *
              10,
          ) / 10
        : 0,
    dinner:
      stats.mealFeedbackTrend.length > 0
        ? Math.round(
            (stats.mealFeedbackTrend.reduce((s, d) => s + d.dinner, 0) /
              stats.mealFeedbackTrend.length) *
              10,
          ) / 10
        : 0,
  };

  return (
    <>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <motion.div variants={fadeScaleIn}>
            <Surface as="div" variant="card" padding="md">
              <SectionHeader
                title="Complaint SLA Command"
                subtitle={`${totalComplaints} complaints · ${resolvedRate}% resolved rate`}
                actionLabel="View Complaints"
                onAction={() => onNavigate('/complaints')}
              />
              {totalComplaints === 0 ? (
                <PanelEmpty
                  icon={<CheckCircle2 className="h-10 w-10" />}
                  title="No complaints logged"
                />
              ) : (
                <ComplaintResolutionHub
                  complaints={stats.complaints}
                  totalComplaints={totalComplaints}
                  resolvedRate={resolvedRate}
                  slaMetrics={stats.complaintSla}
                  onStatusClick={(status) => onNavigate(`/complaints?status=${status}`)}
                  onAgingClick={() => onNavigate('/complaints?status=open')}
                  onManageClick={() => onNavigate('/complaints')}
                />
              )}
            </Surface>
          </motion.div>

          <motion.div variants={fadeScaleIn}>
            <Surface as="div" variant="card" padding="md">
              <SectionHeader
                title="Complaint Impact Categories"
                subtitle={
                  totalComplaints > 0
                    ? `Top ${stats.complaintsByCategory?.length ?? 0} issue categories by volume`
                    : 'No issues logged'
                }
                actionLabel="Manage"
                onAction={() => onNavigate('/complaints')}
              />
              <ComplaintCategoryMatrix
                categories={stats.complaintsByCategory ?? []}
                totalComplaints={totalComplaints}
                onCategoryClick={(cat) => onNavigate(`/complaints?category=${cat}`)}
              />
            </Surface>
          </motion.div>

          <motion.div variants={fadeScaleIn}>
            <Surface as="div" variant="card" padding="md">
              <SectionHeader
                title="Recent Complaints"
                subtitle={`${activeComplaints} active triage cases`}
                actionLabel="All Cases"
                onAction={() => onNavigate('/complaints')}
              />
              {sortedComplaints.length === 0 ? (
                <PanelEmpty
                  icon={<CheckCircle2 className="h-10 w-10" />}
                  title="All clear"
                  description="No unresolved complaints."
                  action={{
                    label: 'New Complaint',
                    onClick: () => onNavigate('/complaints/new'),
                  }}
                />
              ) : (
                <div className="space-y-2">
                  {sortedComplaints.slice(0, 4).map((c) => {
                    const meta = complaintStatusMeta(c.status);
                    const isActive = c.status === 'open' || c.status === 'in_progress';
                    const daysAgo = getDaysAgo(c.createdAt);
                    const showAgeBadge = isActive && daysAgo >= 3;

                    return (
                      <div
                        key={c._id}
                        role="button"
                        tabIndex={0}
                        className={clsx(
                          surfaceNestedClass,
                          'group flex cursor-pointer items-center gap-3 p-3 transition-all duration-(--transition-duration)',
                          'hover:border-(--color-brand-200) hover:shadow-(--shadow-sm)',
                        )}
                        onClick={() => onNavigate(`/complaints/${c._id}`)}
                        onKeyDown={(ev) => {
                          if (ev.key === 'Enter' || ev.key === ' ') {
                            ev.preventDefault();
                            onNavigate(`/complaints/${c._id}`);
                          }
                        }}
                      >
                        <div
                          className={clsx(
                            'h-2.5 w-2.5 flex-shrink-0 rounded-full',
                            c.status === 'open' && 'animate-pulse bg-(--color-danger-500)',
                            c.status === 'in_progress' && 'bg-(--color-warning-500)',
                            c.status === 'resolved' && 'bg-(--color-success-500)',
                            c.status !== 'open' &&
                              c.status !== 'in_progress' &&
                              c.status !== 'resolved' &&
                              'bg-(--chart-bar-secondary)',
                          )}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <p className="text-13 truncate font-semibold text-(--color-text-primary) transition-colors group-hover:text-(--color-brand-600)">
                              {c.title}
                            </p>
                            {showAgeBadge && (
                              <span
                                className={clsx(
                                  'text-3xs flex-shrink-0 rounded-full border px-1.5 py-0.5 font-bold',
                                  daysAgo > 7
                                    ? 'border-(--badge-danger-border) bg-(--badge-danger-bg) text-(--badge-danger-text)'
                                    : 'border-(--badge-warning-border) bg-(--badge-warning-bg) text-(--badge-warning-text)',
                                )}
                              >
                                {daysAgo}d
                              </span>
                            )}
                          </div>
                          <p className="text-2xs mt-0.5 font-medium text-(--color-text-muted)">
                            {c.tenantId?.userId?.name ?? 'Unknown'} · {formatDate(c.createdAt)}
                          </p>
                        </div>
                        <div className="flex flex-shrink-0 items-center gap-1.5">
                          <StatusBadge variant={meta.variant} label={meta.label} />
                          {isActive && (
                            <ArrowRight className="h-3.5 w-3.5 text-(--color-text-muted) opacity-0 transition-opacity group-hover:opacity-100" />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Surface>
          </motion.div>
        </div>

        <div className="space-y-6">
          <motion.div variants={fadeScaleIn}>
            <Surface as="div" variant="card" padding="md">
              <SectionHeader
                title="Meal Quality & Resident Feedback"
                subtitle="14-day rolling satisfaction score with SLA target benchmark"
                actionLabel="View Menus"
                onAction={() => onNavigate('/meals')}
              />
              {stats.mealFeedbackTrend.length === 0 ? (
                <PanelEmpty
                  icon={<UtensilsCrossed className="h-10 w-10" />}
                  title="No meal feedback recorded"
                />
              ) : (
                <MealFeedbackLedger
                  trend={stats.mealFeedbackTrend}
                  averages={mealAvg}
                  onManageClick={() => onNavigate('/meals')}
                />
              )}
            </Surface>
          </motion.div>

          <motion.div variants={fadeScaleIn}>
            <Surface as="div" variant="card" padding="md">
              <SectionHeader
                title="Facility Service Status & Activity"
                subtitle={`${serviceTotal} checks monitored · ${stats.services.operational} operational`}
                actionLabel="View Services"
                onAction={() => onNavigate('/services')}
              />
              {serviceTotal === 0 ? (
                <PanelEmpty
                  icon={<Wifi className="h-10 w-10" />}
                  title="No services configured"
                  action={{ label: 'Add Service', onClick: () => onNavigate('/services/new') }}
                />
              ) : (
                <div className="space-y-5">
                  <div className="flex flex-col items-center justify-between gap-4 sm:flex-row sm:px-4">
                    <GaugeChart
                      value={stats.services.operational}
                      max={serviceTotal}
                      size={120}
                      label="Operational"
                      sublabel={`${stats.services.operational} of ${serviceTotal} up`}
                      colorVar={
                        serviceHealthPct === 100
                          ? '--color-success-500'
                          : serviceHealthPct >= 70
                            ? '--color-warning-500'
                            : '--color-danger-500'
                      }
                    />
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center gap-2 rounded-(--radius-md) border border-(--badge-success-border) bg-(--badge-success-bg) px-3 py-1.5">
                        <span className="h-2 w-2 rounded-full bg-(--color-success-500)" />
                        <span className="text-12 font-bold text-(--badge-success-text)">
                          {stats.services.operational} Operational
                        </span>
                      </div>
                      {stats.services.degraded > 0 && (
                        <div className="flex items-center gap-2 rounded-(--radius-md) border border-(--badge-warning-border) bg-(--badge-warning-bg) px-3 py-1.5">
                          <span className="h-2 w-2 rounded-full bg-(--color-warning-500)" />
                          <span className="text-12 font-bold text-(--badge-warning-text)">
                            {stats.services.degraded} Degraded
                          </span>
                        </div>
                      )}
                      {stats.services.down > 0 && (
                        <div className="flex items-center gap-2 rounded-(--radius-md) border border-(--badge-danger-border) bg-(--badge-danger-bg) px-3 py-1.5">
                          <span className="h-2 w-2 rounded-full bg-(--color-danger-500)" />
                          <span className="text-12 font-bold text-(--badge-danger-text)">
                            {stats.services.down} Outages
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {stats.serviceHistory && stats.serviceHistory.length > 0 && (
                    <div className="border-t border-(--border-color)/60 pt-3">
                      <p className="text-2xs mb-2 font-bold tracking-wider text-(--color-text-muted) uppercase">
                        Recent Status Events (14 Days)
                      </p>
                      <div className="max-h-[160px] overflow-y-auto pr-1">
                        <Timeline
                          events={stats.serviceHistory.slice(0, 5).map((e) => ({
                            id: e.id,
                            date: e.date,
                            title: e.title,
                            description: e.description,
                            status: e.status as 'success' | 'warning' | 'danger',
                          }))}
                          maxHeight={160}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </Surface>
          </motion.div>

          <motion.div variants={fadeScaleIn}>
            <Surface as="div" variant="card" padding="md">
              <SectionHeader
                title="Lead Inquiries Pipeline"
                subtitle={`${stats.enquiries.pending} pending follow-up`}
                actionLabel="View Pipeline"
                onAction={() => onNavigate('/enquiries')}
              />
              {stats.recent.enquiries.length === 0 ? (
                <PanelEmpty
                  icon={<PhoneCall className="h-10 w-10" />}
                  title="No recent enquiries"
                />
              ) : (
                <div className="space-y-2">
                  {stats.recent.enquiries.slice(0, 3).map((e) => (
                    <div
                      key={e._id}
                      role="button"
                      tabIndex={0}
                      className={clsx(
                        surfaceNestedClass,
                        'flex cursor-pointer items-center justify-between p-3 transition-all duration-(--transition-duration)',
                        'hover:border-(--color-brand-200) hover:shadow-(--shadow-sm)',
                      )}
                      onClick={() => onNavigate(`/enquiries/${e._id}`)}
                      onKeyDown={(ev) => {
                        if (ev.key === 'Enter' || ev.key === ' ') {
                          ev.preventDefault();
                          onNavigate(`/enquiries/${e._id}`);
                        }
                      }}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-13 truncate font-semibold text-(--color-text-primary)">
                          {e.name}
                        </p>
                        <p className="text-2xs mt-0.5 font-medium text-(--color-text-muted)">
                          {e.phone} · {formatDate(e.createdAt)}
                        </p>
                      </div>
                      <StatusBadge
                        variant={
                          e.status === 'new'
                            ? 'warning'
                            : e.status === 'contacted'
                              ? 'info'
                              : 'success'
                        }
                        label={e.status.replace(/_/g, ' ')}
                      />
                    </div>
                  ))}
                </div>
              )}
            </Surface>
          </motion.div>
        </div>
      </div>

      {stats.complaintHeatmap && Object.keys(stats.complaintHeatmap).length > 0 && (
        <motion.div variants={fadeScaleIn}>
          <Surface as="div" variant="card" padding="md">
            <SectionHeader
              title="Monthly Incident Density Heatmap"
              subtitle="Click any active calendar date to jump directly to filtered complaints"
              actionLabel="View Calendar"
              onAction={() => onNavigate('/complaints')}
            />
            <div className="flex justify-center py-2">
              <HeatmapCalendar
                data={stats.complaintHeatmap}
                year={new Date().getFullYear()}
                month={new Date().getMonth()}
                colorScale="danger"
                size={15}
                onDayClick={(date, count) => {
                  if (count > 0) onNavigate(`/complaints?date=${date}`);
                }}
              />
            </div>
          </Surface>
        </motion.div>
      )}

      <motion.nav
        aria-label="Quick management links"
        variants={fadeScaleIn}
        className="grid grid-cols-2 gap-3 sm:grid-cols-4"
      >
        {[
          { label: 'Tenants Directory', icon: <Users className="h-4 w-4" />, href: '/tenants' },
          { label: 'Payments & Dues', icon: <CreditCard className="h-4 w-4" />, href: '/payments' },
          { label: 'Rooms & Bed Grid', icon: <BedDouble className="h-4 w-4" />, href: '/rooms' },
          { label: 'Notice Board', icon: <AlertTriangle className="h-4 w-4" />, href: '/notices' },
        ].map((link) => (
          <button
            key={link.href}
            type="button"
            onClick={() => onNavigate(link.href)}
            className={clsx(
              'group text-13 flex items-center gap-2.5 px-4 py-3 font-semibold',
              'text-(--color-text-secondary)',
              'rounded-(--radius-lg) border border-(--border-color) bg-(--color-card-bg) shadow-(--shadow-xs)',
              'transition-all duration-(--transition-duration)',
              'hover:border-(--border-color-hover) hover:text-(--color-brand-600) hover:shadow-(--shadow-sm) focus:outline-none',
            )}
          >
            <span
              className="text-(--color-text-muted) transition-colors group-hover:text-(--color-brand-600)"
              aria-hidden="true"
            >
              {link.icon}
            </span>
            <span>{link.label}</span>
            <ArrowRight
              className="ml-auto h-3.5 w-3.5 -translate-x-1 opacity-0 transition-all duration-150 group-hover:translate-x-0 group-hover:opacity-100"
              aria-hidden="true"
            />
          </button>
        ))}
      </motion.nav>
    </>
  );
}
