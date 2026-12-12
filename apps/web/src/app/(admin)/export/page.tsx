'use client';

/**
 * Central CSV export workspace.
 *
 * Streams sanitized RFC-4180 CSV directly from GET /api/v1/exports/:resource
 * in a single authenticated request with AbortController cancellation and
 * server-side audit logging.
 */

import { useRef, useState } from 'react';
import {
  Download,
  Users,
  CreditCard,
  Receipt,
  AlertTriangle,
  Check,
  Loader2,
  PhoneCall,
  DoorOpen,
  CalendarCheck,
  Zap,
  Package,
  CalendarClock,
  Building2,
  Home,
  Megaphone,
  UtensilsCrossed,
  Shirt,
  WashingMachine,
  Database,
  FileSpreadsheet,
  ShieldCheck,
  Lock,
  X,
} from 'lucide-react';
import {
  downloadCsvExport,
  isExportAbortError,
  type ExportDownloadResult,
} from '@/lib/exportDownload';
import { parseApiError } from '@/lib/errorParser';
import { Button } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/PageHeader';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { StatCard } from '@/components/ui/StatCard';
import type { ExportResource } from '@pg/types';

interface ExportOption {
  resource: ExportResource;
  label: string;
  description: string;
  icon: React.ReactNode;
}

const exportOptions: ExportOption[] = [
  {
    resource: 'tenants',
    label: 'Tenants',
    description: 'Residents, rooms, rent and contact details.',
    icon: <Users className="h-5 w-5" />,
  },
  {
    resource: 'payments',
    label: 'Payments',
    description: 'Payment records with status, mode and amount.',
    icon: <CreditCard className="h-5 w-5" />,
  },
  {
    resource: 'invoices',
    label: 'Invoices',
    description: 'Invoice line items and payment status.',
    icon: <Receipt className="h-5 w-5" />,
  },
  {
    resource: 'complaints',
    label: 'Complaints',
    description: 'Complaint status, severity and resolution.',
    icon: <AlertTriangle className="h-5 w-5" />,
  },
  {
    resource: 'enquiries',
    label: 'Enquiries',
    description: 'Prospect contact details, source and conversion state.',
    icon: <PhoneCall className="h-5 w-5" />,
  },
  {
    resource: 'visitors',
    label: 'Visitors',
    description: 'Visitor purpose and gate times.',
    icon: <DoorOpen className="h-5 w-5" />,
  },
  {
    resource: 'attendance',
    label: 'Attendance',
    description: 'Daily presence and check-in/out records.',
    icon: <CalendarCheck className="h-5 w-5" />,
  },
  {
    resource: 'electricity',
    label: 'Electricity',
    description: 'Meter readings, consumption and billing.',
    icon: <Zap className="h-5 w-5" />,
  },
  {
    resource: 'assets',
    label: 'Assets',
    description: 'Inventory, serial tags, condition and service dates.',
    icon: <Package className="h-5 w-5" />,
  },
  {
    resource: 'leaves',
    label: 'Leaves',
    description: 'Leave reasons, dates and approval state.',
    icon: <CalendarClock className="h-5 w-5" />,
  },
  {
    resource: 'floors',
    label: 'Floors',
    description: 'Floor labels and amenity counts.',
    icon: <Building2 className="h-5 w-5" />,
  },
  {
    resource: 'rooms',
    label: 'Rooms',
    description: 'Room sharing, rent and bed occupancy.',
    icon: <Home className="h-5 w-5" />,
  },
  {
    resource: 'guardians',
    label: 'Guardians',
    description: 'Guardian contacts and linked residents.',
    icon: <ShieldCheck className="h-5 w-5" />,
  },
  {
    resource: 'notices',
    label: 'Notices',
    description: 'Notice posts and audiences.',
    icon: <Megaphone className="h-5 w-5" />,
  },
  {
    resource: 'menus',
    label: 'Menus',
    description: 'Daily menus and meal items.',
    icon: <UtensilsCrossed className="h-5 w-5" />,
  },
  {
    resource: 'laundry-slots',
    label: 'Laundry Slots',
    description: 'Laundry bookings and schedules.',
    icon: <Shirt className="h-5 w-5" />,
  },
  {
    resource: 'washing-machines',
    label: 'Washing Machines',
    description: 'Machines, floors, status and claims.',
    icon: <WashingMachine className="h-5 w-5" />,
  },
];

interface CompletedExport {
  resource: ExportResource;
  label: string;
  result: ExportDownloadResult;
}

export default function ExportPage() {
  const [exporting, setExporting] = useState<ExportResource | null>(null);
  const [completed, setCompleted] = useState<CompletedExport | null>(null);
  const [error, setError] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const abortRef = useRef<AbortController | null>(null);

  const handleCancel = () => {
    abortRef.current?.abort();
    abortRef.current = null;
  };

  const handleExport = async (resource: ExportResource) => {
    const option = exportOptions.find((o) => o.resource === resource);
    const label = option?.label ?? resource;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setExporting(resource);
    setError('');
    setCompleted(null);
    setAnnouncement(`Exporting ${label} data.`);

    try {
      const result = await downloadCsvExport({
        resource,
        profile: 'full',
        signal: controller.signal,
      });

      if (!result.downloaded) {
        setError(`No ${label} records available to export.`);
        setAnnouncement(`No records available to export for ${label}.`);
        return;
      }

      setCompleted({ resource, label, result });
      setAnnouncement(
        result.truncated
          ? `${label} exported with ${result.rowCount.toLocaleString()} records, capped at the ${result.limit.toLocaleString()}-row limit.`
          : `${label} exported with ${result.rowCount.toLocaleString()} records.`,
      );
    } catch (err) {
      if (isExportAbortError(err)) {
        setAnnouncement(`Cancelled ${label} export.`);
        return;
      }
      const message = (await parseApiError(err)).message;
      setError(`Failed to export ${label} data. ${message}`);
      setAnnouncement(`Failed to export ${label} data.`);
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setExporting(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Screen Reader Live Status Announcer */}
      <div role="status" aria-live="polite" className="sr-only">
        {announcement}
      </div>

      <PageHeader
        title="Data Export"
        description="Download office records as spreadsheets for reporting and offline work."
      />

      {/* KPI Overview Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <StatCard
          title="Supported Modules"
          value={`${exportOptions.length} datasets`}
          icon={<Database className="h-5 w-5 text-(--color-brand-600)" />}
        />
        <StatCard
          title="File Format"
          value="CSV spreadsheet"
          icon={<FileSpreadsheet className="h-5 w-5 text-(--color-brand-600)" />}
        />
        <StatCard
          title="Audit Trail"
          value="Each export recorded"
          icon={<ShieldCheck className="h-5 w-5 text-(--color-brand-600)" />}
        />
        <StatCard
          title="Data Security"
          value="Private fields removed"
          icon={<Lock className="h-5 w-5 text-(--color-brand-600)" />}
        />
      </div>

      <ErrorBanner message={error} />

      {completed && (
        <div
          role="status"
          className={`flex items-start justify-between gap-3 rounded-(--radius-lg) border px-4 py-3 text-sm ${
            completed.result.truncated
              ? 'border-(--color-warning-500) bg-(--color-card-bg) text-(--color-text-primary)'
              : 'border-(--border-color) bg-(--color-card-bg) text-(--color-text-primary)'
          }`}
        >
          <span className="min-w-0 flex-1">
            {completed.result.truncated ? (
              <>
                {completed.label} export reached the{' '}
                <span className="font-mono tabular-nums">
                  {completed.result.limit.toLocaleString()}
                </span>
                -row limit (
                <span className="font-mono tabular-nums">
                  {completed.result.rowCount.toLocaleString()}
                </span>{' '}
                rows saved). Open the module page to narrow by date or status.
              </>
            ) : (
              <>
                {completed.label} exported:{' '}
                <span className="font-mono tabular-nums">
                  {completed.result.rowCount.toLocaleString()}
                </span>{' '}
                rows saved.
              </>
            )}
          </span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setCompleted(null)}
            className="shrink-0"
            aria-label="Dismiss export notice"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {exportOptions.map((option) => {
          const isExportingThis = exporting === option.resource;
          const isCompletedThis = completed?.resource === option.resource;
          return (
            <div
              key={option.resource}
              className="flex flex-col rounded-(--radius-xl) border border-(--border-color) bg-(--color-card-bg) p-5 shadow-(--shadow-card) transition-all duration-(--transition-duration) hover:border-(--color-brand-300)"
            >
              <div className="mb-4 flex items-center gap-2 text-(--color-brand-600)">
                <div className="rounded-(--radius-md) border-[length:var(--bw-default)] border-(--border-color) bg-(--color-brand-100) p-2">
                  {option.icon}
                </div>
                <h3 className="font-display text-lg font-bold text-(--color-text-primary)">
                  {option.label}
                </h3>
              </div>
              <p className="font-body mb-5 flex-1 text-sm text-(--color-text-secondary)">
                {option.description}
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant={isCompletedThis ? 'primary' : 'outline'}
                  size="md"
                  onClick={() => void handleExport(option.resource)}
                  loading={isExportingThis}
                  className="flex-1"
                  disabled={exporting !== null}
                  aria-label={`Export ${option.label} data as CSV`}
                >
                  {isExportingThis ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
                      Exporting {option.label}...
                    </>
                  ) : isCompletedThis ? (
                    <>
                      <Check className="h-4 w-4" />
                      <span>
                        Exported (
                        <span className="font-mono tabular-nums">
                          {completed.result.rowCount.toLocaleString()}
                        </span>
                        )
                      </span>
                    </>
                  ) : (
                    <>
                      <Download className="h-4 w-4" />
                      Export {option.label}
                    </>
                  )}
                </Button>
                {isExportingThis && (
                  <Button
                    variant="ghost"
                    size="md"
                    onClick={handleCancel}
                    aria-label={`Cancel ${option.label} export`}
                  >
                    <X className="h-4 w-4" />
                    Cancel
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <p className="text-2xs font-medium text-(--color-text-muted)">
        Exports include up to <span className="font-mono tabular-nums">50,000</span> records;
        private sign-in fields are left out, and each export is written to the audit trail.
      </p>
    </div>
  );
}
