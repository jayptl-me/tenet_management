'use client';

import type { ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Clock, ArrowRight } from 'lucide-react';
import type { IComplaintSlaMetrics } from '@pg/types';
import type { RoomBedMatrixItem } from '@/components/ui/RoomBedHeatmap';
import { Button } from '@/components/ui/Button';
import { chartTokens } from '@/lib/chart-theme';

export interface RevenueHistoryPoint {
  month: string;
  collected: number;
  expected: number;
}

export interface MealFeedbackTrendPoint {
  date: string;
  breakfast: number;
  lunch: number;
  dinner: number;
}

export interface PaymentFunnelStage {
  count: number;
  totalAmount: number;
}

export interface OccupancyHistoryPoint {
  month: string;
  occupied: number;
  total: number;
}

export interface ServiceHistoryEvent {
  id: string;
  date: string;
  title: string;
  description: string;
  status: 'success' | 'warning' | 'danger';
}

export interface DashboardStats {
  occupancy: { totalRooms: number; totalBeds?: number; occupiedBeds: number; vacancyRate: number };
  revenue: { collected: number; expected: number; month: string };
  complaints: { open: number; inProgress: number; resolved: number; dismissed: number };
  services: { operational: number; degraded: number; down: number };
  enquiries: { pending: number; contacted?: number; newThisWeek?: number };
  pendingVerifications?: number;
  recent: {
    complaints: Array<{
      _id: string;
      title: string;
      status: string;
      category?: string;
      tenantId?: { userId?: { name: string } };
      createdAt: string;
    }>;
    enquiries: Array<{
      _id: string;
      name: string;
      phone: string;
      status: string;
      createdAt: string;
    }>;
  };
  revenueHistory: RevenueHistoryPoint[];
  occupancyHistory?: OccupancyHistoryPoint[];
  mealFeedbackTrend: MealFeedbackTrendPoint[];
  complaintsByCategory: Array<{ _id: string; count: number }>;
  paymentFunnel: Record<string, PaymentFunnelStage>;
  amenityHealth: Record<
    string,
    { operational: number; degraded: number; down: number; total: number }
  >;
  complaintHeatmap: Record<string, number>;
  serviceHistory?: ServiceHistoryEvent[];
  roomOccupancyMatrix?: RoomBedMatrixItem[];
  complaintSla?: IComplaintSlaMetrics;
}

export const STATUS_PRIORITY: Record<string, number> = {
  open: 0,
  in_progress: 1,
  resolved: 2,
  dismissed: 3,
};

export const FUNNEL_COLORS: Record<string, { color: string; ink?: string }> = {
  draft: { color: chartTokens.barSecondary, ink: 'var(--chart-label)' },
  sent: { color: 'var(--color-info-500)', ink: 'var(--color-on-info)' },
  partial: { color: chartTokens.warning, ink: 'var(--color-on-warning)' },
  paid: { color: chartTokens.success, ink: 'var(--color-on-success)' },
  overdue: { color: chartTokens.danger, ink: 'var(--color-on-danger)' },
};

export const FUNNEL_ORDER = ['paid', 'sent', 'partial', 'overdue', 'draft'];

export function formatDate(dateStr: string | null | undefined): string {
  if (dateStr == null) return 'N/A';
  try {
    return new Date(dateStr).toLocaleDateString('en-IN');
  } catch {
    return dateStr;
  }
}

export function getDaysAgo(dateStr: string): number {
  const created = new Date(dateStr);
  const now = new Date();
  return Math.floor((now.getTime() - created.getTime()) / (1000 * 60 * 60 * 24));
}

export function complaintStatusMeta(status: string): {
  variant: 'success' | 'warning' | 'danger' | 'info' | 'neutral';
  label: string;
  icon: ReactNode;
} {
  switch (status) {
    case 'open':
      return { variant: 'danger', label: 'Open', icon: <AlertTriangle className="h-3 w-3" /> };
    case 'in_progress':
      return { variant: 'warning', label: 'In Progress', icon: <Clock className="h-3 w-3" /> };
    case 'resolved':
      return { variant: 'success', label: 'Resolved', icon: <CheckCircle2 className="h-3 w-3" /> };
    case 'dismissed':
      return { variant: 'neutral', label: 'Dismissed', icon: <CheckCircle2 className="h-3 w-3" /> };
    default:
      return { variant: 'neutral', label: status, icon: null };
  }
}

export function SectionHeader({
  title,
  subtitle,
  actionLabel,
  onAction,
}: {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h3 className="font-display text-15 sm:text-16 font-bold tracking-tight text-(--color-text-primary)">
          {title}
        </h3>
        {subtitle && (
          <p className="text-2xs sm:text-12 mt-0.5 leading-snug font-medium text-(--color-text-muted)">
            {subtitle}
          </p>
        )}
      </div>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="group text-12 inline-flex flex-shrink-0 items-center gap-1 font-semibold text-(--color-brand-600) transition-colors hover:text-(--color-brand-700) focus:outline-none"
        >
          <span>{actionLabel}</span>
          <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
        </button>
      )}
    </div>
  );
}

export function PanelEmpty({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description?: string;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
      <div className="mb-2 text-(--color-text-muted)">{icon}</div>
      <p className="text-13 font-semibold text-(--color-text-primary)">{title}</p>
      {description && (
        <p className="text-2xs mt-1 max-w-xs leading-relaxed font-medium text-(--color-text-muted)">
          {description}
        </p>
      )}
      {action && (
        <Button variant="outline" size="sm" className="mt-3" onClick={action.onClick}>
          {action.label}
        </Button>
      )}
    </div>
  );
}
