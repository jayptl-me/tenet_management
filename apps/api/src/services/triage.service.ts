import type { IOperationalTriageSummary } from '@pg/types';
import { AppConfig } from '../models/appConfig.js';
import { Asset } from '../models/asset.js';
import { Complaint } from '../models/complaint.js';
import { Enquiry } from '../models/enquiry.js';
import { Invoice } from '../models/invoice.js';
import { LeaveApplication } from '../models/leaveApplication.js';
import { Payment } from '../models/payment.js';
import { ServiceStatus } from '../models/serviceStatus.js';
import { Tenant } from '../models/tenant.js';

const HOURS_48_MS = 48 * 60 * 60 * 1000;
const DAYS_7_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Compute all nine operational triage queue counts in parallel.
 * Shared by GET /dashboard/stats, GET /dashboard/badges, and SSE `badges-update`.
 * Never returns tenant PII (counts only).
 */
export async function getOperationalTriageSummary(
  now: Date = new Date(),
): Promise<IOperationalTriageSummary> {
  const fortyEightHoursAgo = new Date(now.getTime() - HOURS_48_MS);
  const sevenDaysFromNow = new Date(now.getTime() + DAYS_7_MS);
  const startOfTodayUtc = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );

  const [
    config,
    pendingVerifications,
    overdueInvoices,
    agingComplaints,
    serviceIssues,
    rawPendingLeaves,
    unverifiedKyc,
    assetAlerts,
    upcomingCheckouts,
    newEnquiries,
  ] = await Promise.all([
    AppConfig.findOne().select('features.attendanceEnabled').lean(),
    Payment.countDocuments({ status: 'pending_verification' } as Record<string, unknown>),
    Invoice.countDocuments({
      $or: [
        { status: 'overdue' },
        {
          status: { $in: ['sent', 'partial'] },
          dueDate: { $ne: null, $lt: now },
        },
      ],
    } as Record<string, unknown>),
    Complaint.countDocuments({
      status: { $in: ['open', 'in_progress'] },
      createdAt: { $lt: fortyEightHoursAgo },
    } as Record<string, unknown>),
    ServiceStatus.countDocuments({
      status: { $in: ['down', 'degraded'] },
    } as Record<string, unknown>),
    LeaveApplication.countDocuments({ status: 'pending' } as Record<string, unknown>),
    Tenant.countDocuments({
      isActive: true,
      'documents.isVerified': { $ne: true },
    } as Record<string, unknown>),
    Asset.countDocuments({
      status: { $ne: 'retired' },
      $or: [
        { status: { $in: ['under_maintenance', 'damaged'] } },
        {
          lowStockThreshold: { $gt: 0 },
          $expr: { $lte: ['$quantity', '$lowStockThreshold'] },
        },
        {
          nextServiceDate: { $ne: null, $lte: sevenDaysFromNow },
        },
      ],
    } as Record<string, unknown>),
    Tenant.countDocuments({
      isActive: true,
      moveOutDate: { $ne: null, $gte: startOfTodayUtc, $lte: sevenDaysFromNow },
    } as Record<string, unknown>),
    Enquiry.countDocuments({ status: 'new' } as Record<string, unknown>),
  ]);

  const attendanceEnabled =
    (config as { features?: { attendanceEnabled?: boolean } } | null)?.features
      ?.attendanceEnabled ?? false;
  const pendingLeaves = attendanceEnabled ? rawPendingLeaves : 0;

  const criticalCount = overdueInvoices + agingComplaints + serviceIssues + pendingVerifications;
  const reviewCount =
    pendingLeaves + unverifiedKyc + assetAlerts + upcomingCheckouts + newEnquiries;
  const totalAlerts = criticalCount + reviewCount;

  return {
    pendingVerifications,
    overdueInvoices,
    agingComplaints,
    serviceIssues,
    pendingLeaves,
    unverifiedKyc,
    assetAlerts,
    upcomingCheckouts,
    newEnquiries,
    totalAlerts,
    criticalCount,
    reviewCount,
  };
}
