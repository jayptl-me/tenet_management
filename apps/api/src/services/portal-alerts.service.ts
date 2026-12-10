import mongoose from 'mongoose';
import type { IPortalAlert, IPortalAlertsSummary } from '@pg/types';
import { AppConfig, DEFAULT_AMENITY_DEFINITIONS } from '../models/appConfig.js';
import { Notification } from '../models/notification.js';
import { Tenant } from '../models/tenant.js';
import { Room } from '../models/room.js';
import { Invoice } from '../models/invoice.js';
import { ServiceStatus } from '../models/serviceStatus.js';
import { Guardian } from '../models/guardian.js';
import { AttendanceRecord } from '../models/attendanceRecord.js';
import { getUnreadCount } from './notification.service.js';
import { getInvoiceBalance } from './payment-status.service.js';
import { AppError, safeFilter } from '../lib/routeUtils.js';

function formatInr(amount: number): string {
  return Math.round(amount).toLocaleString('en-IN');
}

function daysBetween(earlier: Date, later: Date): number {
  const diffMs = later.getTime() - earlier.getTime();
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
}

function toYmd(d: Date): string {
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Build prioritized active portal alerts for an authenticated tenant or guardian.
 * Honors feature flags: guardianPortalEnabled, attendanceEnabled, emergencyAlertsEnabled.
 */
export async function getPortalAlerts(
  userId: string,
  role: 'tenant' | 'guardian',
): Promise<IPortalAlertsSummary> {
  const config = await AppConfig.findOne().select('features amenityDefinitions').lean();
  const features = (config as { features?: Record<string, boolean> } | null)?.features;

  const guardianPortalEnabled = features?.guardianPortalEnabled ?? true;
  const attendanceEnabled = features?.attendanceEnabled ?? false;
  const emergencyAlertsEnabled = features?.emergencyAlertsEnabled ?? true;

  if (role === 'guardian' && !guardianPortalEnabled) {
    throw new AppError(
      'Feature "guardianPortalEnabled" is disabled in app configuration.',
      403,
      'FEATURE_DISABLED',
    );
  }

  const alerts: IPortalAlert[] = [];
  const now = new Date();
  const userObjectId = new mongoose.Types.ObjectId(userId);

  // 1. Unread emergency notifications (both roles, if emergencyAlertsEnabled)
  if (emergencyAlertsEnabled) {
    const emergencyDocs = (await Notification.find(
      safeFilter({
        type: 'emergency',
        unreadBy: userObjectId,
      }),
    )
      .sort({ sentAt: -1 })
      .limit(5)
      .lean()) as unknown as Array<{
      _id: unknown;
      title: string;
      body: string;
      sentAt?: Date;
      createdAt?: Date;
    }>;

    for (const doc of emergencyDocs) {
      const notifId = String(doc._id);
      alerts.push({
        id: `emergency:${notifId}`,
        category: 'emergency',
        severity: 'critical',
        priority: 1,
        title: doc.title,
        body: doc.body,
        actionLabel: 'View',
        targetRoute: role === 'guardian' ? '/guardian/notifications' : '/tenant/notifications',
        notificationId: notifId,
        createdAt: (doc.sentAt ?? doc.createdAt ?? now).toISOString(),
      });
    }
  }

  // 2. Role-specific proactive alerts
  if (role === 'tenant') {
    const tenant = (await Tenant.findOne(safeFilter({ userId: userObjectId, isActive: true }))
      .select('_id roomId')
      .lean()) as unknown as { _id?: unknown; roomId?: unknown } | null;

    if (tenant?._id) {
      const tenantId = String(tenant._id);

      // 2a. Overdue invoices
      const candidateInvoices = (await Invoice.find(
        safeFilter({
          tenantId,
          status: { $in: ['overdue', 'partial', 'sent'] },
        }),
      )
        .sort({ dueDate: 1, createdAt: -1 })
        .limit(10)
        .lean()) as unknown as Array<{
        _id: unknown;
        invoiceNumber: string;
        month: string;
        totalAmount: number;
        dueDate?: Date | null;
        status: string;
        createdAt?: Date;
      }>;

      let overdueAdded = 0;
      for (const inv of candidateInvoices) {
        if (overdueAdded >= 3) break;
        const isOverdue =
          inv.status === 'overdue' || (inv.dueDate != null && new Date(inv.dueDate) < now);
        if (!isOverdue) continue;

        const remaining = await getInvoiceBalance(String(inv._id), inv.totalAmount || 0);
        if (remaining <= 0.001) continue;

        const daysOverdue = inv.dueDate ? daysBetween(new Date(inv.dueDate), now) : 0;
        const body =
          daysOverdue > 0
            ? `Invoice ${inv.invoiceNumber} was due ${daysOverdue} day${daysOverdue === 1 ? '' : 's'} ago`
            : `Invoice ${inv.invoiceNumber} (${inv.month}) is overdue`;

        alerts.push({
          id: `overdue_invoice:${String(inv._id)}`,
          category: 'overdue_invoice',
          severity: 'warning',
          priority: 2,
          title: `Rent Overdue · INR ${formatInr(remaining)}`,
          body,
          actionLabel: 'Pay now',
          targetRoute: `/tenant/invoices/${String(inv._id)}`,
          createdAt: (inv.dueDate ?? inv.createdAt ?? now).toISOString(),
          metadata: {
            invoiceId: String(inv._id),
            invoiceNumber: inv.invoiceNumber,
            amountDue: Math.round(remaining * 100) / 100,
          },
        });
        overdueAdded += 1;
      }

      // 2b. Active floor service outages
      if (tenant.roomId) {
        const room = (await Room.findById(tenant.roomId)
          .select('floorId')
          .lean()) as unknown as { floorId?: unknown } | null;

        if (room?.floorId) {
          const outages = (await ServiceStatus.find(
            safeFilter({
              floorId: room.floorId,
              status: { $in: ['down', 'degraded'] },
            }),
          )
            .sort({ lastUpdatedAt: -1 })
            .limit(5)
            .lean()) as unknown as Array<{
            _id: unknown;
            serviceType: string;
            status: 'down' | 'degraded';
            note?: string;
            lastUpdatedAt?: Date;
            updatedAt?: Date;
          }>;

          const defs =
            (
              config as {
                amenityDefinitions?: Array<{ key: string; label: string }>;
              } | null
            )?.amenityDefinitions ?? [];
          const labelMap = new Map<string, string>();
          for (const d of defs.length > 0 ? defs : DEFAULT_AMENITY_DEFINITIONS) {
            labelMap.set(d.key, d.label);
          }

          for (const svc of outages) {
            const label =
              labelMap.get(svc.serviceType) ??
              svc.serviceType
                .split('_')
                .map((w) => (w ? w[0]!.toUpperCase() + w.slice(1) : ''))
                .join(' ');
            const isDown = svc.status === 'down';
            alerts.push({
              id: `service_outage:${String(svc._id)}`,
              category: 'service_outage',
              severity: isDown ? 'critical' : 'warning',
              priority: isDown ? 2 : 3,
              title: isDown ? `${label} Outage` : `${label} Degraded`,
              body:
                svc.note?.trim() ||
                `${label} is currently ${svc.status} on your floor.`,
              actionLabel: 'View',
              targetRoute: '/tenant/services',
              createdAt: (svc.lastUpdatedAt ?? svc.updatedAt ?? now).toISOString(),
              metadata: {
                serviceType: svc.serviceType,
                status: svc.status,
              },
            });
          }
        }
      }
    }
  } else if (role === 'guardian') {
    const guardian = (await Guardian.findOne(
      safeFilter({ userId: userObjectId, isActive: true }),
    )
      .select('tenantId')
      .lean()) as unknown as { tenantId?: unknown } | null;

    if (guardian?.tenantId) {
      const wardTenantId = String(guardian.tenantId);

      // 2a. Ward attendance anomalies (last 7 days, if attendanceEnabled)
      if (attendanceEnabled) {
        const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        const anomalies = (await AttendanceRecord.find(
          safeFilter({
            tenantId: wardTenantId,
            status: { $in: ['absent', 'not_returned'] },
            date: { $gte: toYmd(sevenDaysAgo) },
          }),
        )
          .sort({ date: -1 })
          .limit(3)
          .lean()) as unknown as Array<{
          _id: unknown;
          date: string;
          status: 'absent' | 'not_returned';
          notes?: string;
          updatedAt?: Date;
          createdAt?: Date;
        }>;

        for (const rec of anomalies) {
          const isNotReturned = rec.status === 'not_returned';
          alerts.push({
            id: `attendance_anomaly:${String(rec._id)}`,
            category: 'attendance_anomaly',
            severity: isNotReturned ? 'critical' : 'warning',
            priority: 2,
            title: isNotReturned ? 'Ward Not Returned' : 'Missed Attendance',
            body: rec.notes?.trim()
              ? `Marked ${rec.status.replace('_', ' ')} on ${rec.date} - ${rec.notes.trim()}`
              : `Ward was marked ${rec.status.replace('_', ' ')} on ${rec.date}`,
            actionLabel: 'View',
            targetRoute: '/guardian/attendance',
            createdAt: (rec.updatedAt ?? rec.createdAt ?? now).toISOString(),
            metadata: {
              attendanceId: String(rec._id),
              date: rec.date,
              status: rec.status,
            },
          });
        }
      }

      // 2b. Ward overdue dues
      const wardInvoices = (await Invoice.find(
        safeFilter({
          tenantId: wardTenantId,
          status: { $in: ['overdue', 'partial', 'sent'] },
        }),
      )
        .select('_id invoiceNumber totalAmount dueDate status createdAt')
        .lean()) as unknown as Array<{
        _id: unknown;
        invoiceNumber: string;
        totalAmount: number;
        dueDate?: Date | null;
        status: string;
        createdAt?: Date;
      }>;

      let overdueTotal = 0;
      let overdueCount = 0;
      let earliestDue: Date | null = null;

      for (const inv of wardInvoices) {
        const isOverdue =
          inv.status === 'overdue' || (inv.dueDate != null && new Date(inv.dueDate) < now);
        if (!isOverdue) continue;
        const remaining = await getInvoiceBalance(String(inv._id), inv.totalAmount || 0);
        if (remaining > 0.001) {
          overdueTotal += remaining;
          overdueCount += 1;
          if (inv.dueDate && (!earliestDue || new Date(inv.dueDate) < earliestDue)) {
            earliestDue = new Date(inv.dueDate);
          }
        }
      }

      if (overdueCount > 0 && overdueTotal > 0) {
        alerts.push({
          id: `ward_dues:${wardTenantId}`,
          category: 'ward_dues',
          severity: 'warning',
          priority: 2,
          title: `Ward Dues Overdue · INR ${formatInr(overdueTotal)}`,
          body: `${overdueCount} overdue invoice${overdueCount === 1 ? '' : 's'} pending settlement.`,
          actionLabel: 'Details',
          targetRoute: '/guardian',
          createdAt: (earliestDue ?? now).toISOString(),
          metadata: {
            overdueCount,
            overdueTotal: Math.round(overdueTotal * 100) / 100,
          },
        });
      }
    }
  }

  alerts.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    return b.createdAt.localeCompare(a.createdAt);
  });

  const unreadCount = await getUnreadCount(userId);

  return {
    alerts,
    unreadCount,
    generatedAt: now.toISOString(),
  };
}
