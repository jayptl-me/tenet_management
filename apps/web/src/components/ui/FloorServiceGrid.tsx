'use client';

import { useState, useEffect, useMemo } from 'react';
import {
  Wrench,
  ChevronDown,
  AlertTriangle,
  Wifi,
  Zap,
  Droplets,
  Thermometer,
  Shield,
  Shirt,
  Sparkles,
  ArrowUpDown,
  Car,
  BedSingle,
  ScrollText,
  MoonStar,
  Fan,
  Refrigerator,
  type LucideIcon,
} from 'lucide-react';
import { api } from '@/lib/api';
import type { AmenityDefinition } from '@pg/types';
import { ServiceStatusChip } from './ServiceStatusIndicator';
import { SERVICE_STATUS_META, ServiceStatusGlyph } from './StatusGlyphs';

// ── Dynamic icon resolution: lucide name (kebab-case) → component ──
const ICON_MAP: Record<string, LucideIcon> = {
  wifi: Wifi,
  zap: Zap,
  droplets: Droplets,
  thermometer: Thermometer,
  shield: Shield,
  shirt: Shirt,
  sparkles: Sparkles,
  'arrow-up-down': ArrowUpDown,
  car: Car,
  wrench: Wrench,
  'bed-single': BedSingle,
  'scroll-text': ScrollText,
  'moon-star': MoonStar,
  fan: Fan,
  refrigerator: Refrigerator,
  'chevron-down': ChevronDown,
  'alert-triangle': AlertTriangle,
};

function resolveIcon(iconName: string): LucideIcon {
  return ICON_MAP[iconName] ?? Wrench;
}

// ── Status styling (theme-token based, static) ──
const STATUS_CONFIG = {
  operational: {
    dot: 'bg-(--color-success-500)',
    bg: 'bg-(--color-success-50) border-(--color-success-200)',
    text: 'text-(--color-success-700)',
    label: 'Operational',
  },
  degraded: {
    dot: 'bg-(--color-warning-500)',
    bg: 'bg-(--color-warning-50) border-(--color-warning-200)',
    text: 'text-(--color-warning-700)',
    label: 'Degraded',
  },
  down: {
    dot: 'bg-(--color-danger-500)',
    bg: 'bg-(--color-danger-50) border-(--color-danger-200)',
    text: 'text-(--color-danger-700)',
    label: 'Down',
  },
} as const;

// ── Types ──
interface FloorService {
  _id?: string;
  serviceType: string;
  status: keyof typeof STATUS_CONFIG;
  note?: string;
  openComplaintCount?: number;
  lastUpdatedAt?: string;
  floor?: { label: string };
}

interface FloorServiceGridProps {
  floorId: string;
  floorLabel?: string;
  compact?: boolean;
  onReportIssue?: (serviceType: string) => void;
}

// ── Main Component ──
export function FloorServiceGrid({
  floorId,
  floorLabel,
  compact = false,
  onReportIssue,
}: FloorServiceGridProps) {
  const [services, setServices] = useState<FloorService[]>([]);
  const [definitions, setDefinitions] = useState<AmenityDefinition[]>([]);
  const [loading, setLoading] = useState(() => !!floorId);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [prevFloorId, setPrevFloorId] = useState(floorId);

  // Fetch amenity definitions once (for label/icon resolution)
  useEffect(() => {
    api
      .get('app-config')
      .json<{ success: boolean; data: { amenityDefinitions?: AmenityDefinition[] } }>()
      .then((res) => {
        setDefinitions(res.data?.amenityDefinitions ?? []);
      })
      .catch(() => {
        // Silently fail — use fallback labels from serviceType
      });
  }, []);

  // Reset loading/error when the floor changes (render-time adjustment
  // instead of an effect).
  if (prevFloorId !== floorId) {
    setPrevFloorId(floorId);
    if (floorId) {
      setLoading(true);
      setError('');
    } else {
      setLoading(false);
    }
  }

  // Fetch floor services
  useEffect(() => {
    if (!floorId) return;

    api
      .get(`services/floor/${floorId}/with-complaints`)
      .json<{ success: boolean; data: { services: FloorService[]; totalRooms: number } }>()
      .then((res) => {
        setServices(res.data.services ?? []);
      })
      .catch((err) => {
        setError(err?.message ?? 'Failed to load services');
      })
      .finally(() => setLoading(false));
  }, [floorId]);

  // Resolve label dynamically from definitions or fall back to formatted serviceType
  const resolveLabel = (serviceType: string): string => {
    const def = definitions.find((d) => d.key === serviceType);
    if (def) return def.label;
    // Fallback: format snake_case → Title Case
    return serviceType.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  };

  // Resolve icon dynamically
  const getIcon = (serviceType: string): LucideIcon => {
    const def = definitions.find((d) => d.key === serviceType);
    if (def) return resolveIcon(def.icon);
    return Wrench;
  };

  // Filter to only per-floor amenities (if definitions loaded)
  const perFloorServices = useMemo(() => {
    if (definitions.length === 0) return services; // Can't filter, show all
    const perFloorKeys = new Set(definitions.filter((d) => d.isPerFloor).map((d) => d.key));
    return services.filter((s) => perFloorKeys.has(s.serviceType));
  }, [services, definitions]);

  // ── Loading State ──
  if (loading) {
    return (
      <div className="flex items-center gap-2 text-xs text-(--color-surface-400)">
        <div className="h-3 w-3 animate-spin rounded-full border-[length:var(--bw-default)] border-(--color-surface-300) border-t-(--color-brand-500)" />
        Loading services...
      </div>
    );
  }

  // ── Error State ──
  if (error && services.length === 0) {
    return (
      <div className="flex items-center gap-1.5 text-xs text-(--color-danger-600)">
        <AlertTriangle className="h-3 w-3" />
        {error}
      </div>
    );
  }

  // ── Empty State ──
  if (perFloorServices.length === 0) return null;

  // ── Compute aggregates ──
  const anyDown = perFloorServices.some((s) => s.status === 'down');
  const anyDegraded = perFloorServices.some((s) => s.status === 'degraded');
  const totalComplaints = perFloorServices.reduce((sum, s) => sum + (s.openComplaintCount ?? 0), 0);

  // ── Compact Mode ──
  if (compact) {
    const visibleCount = 6;
    const visibleServices = perFloorServices.slice(0, visibleCount);
    const hasMore = perFloorServices.length > visibleCount;

    return (
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-1.5">
          {visibleServices.map((svc) => (
            <ServiceStatusChip
              key={svc.serviceType}
              label={resolveLabel(svc.serviceType)}
              status={svc.status}
              openComplaintCount={svc.openComplaintCount}
            />
          ))}
          {hasMore && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (expanded && !isClosing) {
                  setIsClosing(true);
                } else {
                  setIsClosing(false);
                  setExpanded(true);
                }
              }}
              className="text-10 control-press inline-flex items-center gap-0.5 font-semibold text-(--color-text-muted) hover:text-(--color-text-secondary)"
            >
              +{perFloorServices.length - visibleCount} more{' '}
              <ChevronDown className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Expanded details */}
        {expanded && (
          <div
            data-state={isClosing ? 'closed' : 'open'}
            onAnimationEnd={(event) => {
              if (isClosing && event.target === event.currentTarget) {
                setExpanded(false);
                setIsClosing(false);
              }
            }}
            className="motion-pop mt-2 space-y-1 rounded-[var(--radius-md)] border-[length:var(--bw-default)] border-(--border-color) bg-(--color-field-bg) p-2"
          >
            {perFloorServices.map((svc) => {
              const cfg = STATUS_CONFIG[svc.status] ?? STATUS_CONFIG.operational;
              const meta = SERVICE_STATUS_META[svc.status] ?? SERVICE_STATUS_META.operational;
              const Icon = getIcon(svc.serviceType);
              return (
                <div
                  key={svc.serviceType}
                  className="flex items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-1.5">
                    <ServiceStatusGlyph status={svc.status} className="h-3.5 w-3.5" />
                    <Icon className="h-3 w-3 text-(--color-text-muted)" aria-hidden="true" />
                    <span className="font-semibold text-(--color-text-primary)">
                      {resolveLabel(svc.serviceType)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`text-10 font-semibold ${cfg.text}`}>{meta.shortLabel}</span>
                    {svc.openComplaintCount ? (
                      <span className="text-10 inline-flex min-w-[14px] items-center gap-0.5 rounded-full bg-(--color-danger-100) px-1.5 py-0.5 font-mono font-bold text-(--color-danger-700)">
                        <AlertTriangle className="h-2.5 w-2.5" aria-hidden="true" />
                        {svc.openComplaintCount}
                      </span>
                    ) : null}
                    {onReportIssue && svc.status !== 'operational' && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onReportIssue(svc.serviceType);
                        }}
                        className="text-10 rounded px-1 py-0.5 font-semibold text-(--color-brand-600) transition-colors duration-[var(--transition-duration)] hover:bg-(--color-brand-50)"
                      >
                        Report
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // ── Full Grid Mode ──
  return (
    <div className="space-y-2">
      {/* Header with health summary */}
      {floorLabel && (
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="font-display text-sm font-bold text-(--color-text-primary)">
            {floorLabel}
          </h4>
          {anyDown ? (
            <span className="text-10 inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-(--color-danger-200) bg-(--color-card-bg) px-2 py-0.5 font-semibold text-(--color-danger-700)">
              <ServiceStatusGlyph status="down" className="h-3 w-3" />
              Service Issues
            </span>
          ) : anyDegraded ? (
            <span className="text-10 inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-(--color-warning-200) bg-(--color-card-bg) px-2 py-0.5 font-semibold text-(--color-warning-700)">
              <ServiceStatusGlyph status="degraded" className="h-3 w-3" />
              Degraded
            </span>
          ) : (
            <span className="text-10 inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-(--color-success-200) bg-(--color-card-bg) px-2 py-0.5 font-semibold text-(--color-success-700)">
              <ServiceStatusGlyph status="operational" className="h-3 w-3" />
              No outage
            </span>
          )}
          {totalComplaints > 0 && (
            <span className="text-10 inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-(--color-danger-200) bg-(--color-card-bg) px-2 py-0.5 font-semibold text-(--color-danger-700)">
              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
              {totalComplaints} open
            </span>
          )}
        </div>
      )}

      {/* Service cards grid */}
      <div className="flex flex-wrap items-center gap-2">
        {perFloorServices.map((svc) => (
          <ServiceStatusChip
            key={svc.serviceType}
            label={resolveLabel(svc.serviceType)}
            status={svc.status}
            openComplaintCount={svc.openComplaintCount}
          />
        ))}
      </div>
    </div>
  );
}
