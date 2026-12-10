'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { clsx } from 'clsx';
import {
  Search,
  LayoutDashboard,
  Users,
  Building2,
  BedDouble,
  CreditCard,
  Receipt,
  Zap,
  MessageSquare,
  PhoneCall,
  Utensils,
  ClipboardList,
  Megaphone,
  DoorOpen,
  ShieldCheck,
  Package,
  CalendarCheck,
  CalendarClock,
  Bell,
  Shirt,
  FileSpreadsheet,
  ScrollText,
  Settings,
  Wifi,
  Sun,
  Moon,
  LogOut,
  type LucideIcon,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { modalOverlay, modalContent } from '@/lib/animations';
import { useAppConfigPublic } from '@/hooks/useAppConfig';
import { useApiQuery } from '@/hooks/useApiQuery';
import { StatusBadge, statusToVariant } from '@/components/ui/StatusBadge';
import { ShimmerBlock } from '@/components/ui/Skeleton';
import type { GlobalSearchResponse, SearchEntityType, SearchResultItem } from '@pg/types';

// ── Types ──────────────────────────────────────────────

interface CommandAction {
  id: string;
  label: string;
  category: string;
  href?: string;
  keywords?: string[];
  icon: LucideIcon;
  action?: () => void;
  /** AppConfig feature flag key; hidden when flag is false (same as Sidebar). */
  featureFlag?: string;
}

// Matches Sidebar FEATURE_DEFAULTS
const FEATURE_DEFAULTS: Record<string, boolean> = {
  attendanceEnabled: false,
  laundryEnabled: true,
  messFeedbackEnabled: true,
  visitorManagementEnabled: true,
  guardianPortalEnabled: true,
  noticeBoardEnabled: true,
};

// ── Command Data ───────────────────────────────────────

function buildCommands(
  onToggleTheme: () => void,
  onLogout: () => void,
  isDark: boolean,
): CommandAction[] {
  return [
    // Pages
    {
      id: 'dashboard',
      label: 'Dashboard',
      category: 'Pages',
      href: '/dashboard',
      keywords: ['home', 'overview'],
      icon: LayoutDashboard,
    },
    {
      id: 'tenants',
      label: 'Tenants',
      category: 'Pages',
      href: '/tenants',
      keywords: ['renters', 'occupants', 'residents'],
      icon: Users,
    },
    {
      id: 'rooms',
      label: 'Rooms',
      category: 'Pages',
      href: '/rooms',
      keywords: ['beds', 'accommodation'],
      icon: BedDouble,
    },
    {
      id: 'floors',
      label: 'Floors',
      category: 'Pages',
      href: '/floors',
      keywords: ['levels', 'building'],
      icon: Building2,
    },
    {
      id: 'payments',
      label: 'Payments',
      category: 'Financial',
      href: '/payments',
      keywords: ['transactions', 'upi'],
      icon: CreditCard,
    },
    {
      id: 'invoices',
      label: 'Invoices',
      category: 'Financial',
      href: '/invoices',
      keywords: ['bills', 'receipts'],
      icon: Receipt,
    },
    {
      id: 'electricity',
      label: 'Electricity',
      category: 'Financial',
      href: '/electricity',
      keywords: ['power', 'units', 'meter'],
      icon: Zap,
    },
    {
      id: 'laundry',
      label: 'Laundry',
      category: 'Operations',
      href: '/laundry',
      keywords: ['wash', 'slots'],
      icon: Shirt,
      featureFlag: 'laundryEnabled',
    },
    {
      id: 'washing-machines',
      label: 'Washing Machines',
      category: 'Operations',
      href: '/washing-machines',
      keywords: ['wash', 'machines', 'dryer', 'timer', 'laundry'],
      icon: Shirt,
      featureFlag: 'laundryEnabled',
    },
    {
      id: 'meals',
      label: 'Meals',
      category: 'Operations',
      href: '/meals',
      keywords: ['food', 'feedback'],
      icon: Utensils,
      featureFlag: 'messFeedbackEnabled',
    },
    {
      id: 'menus',
      label: 'Menus',
      category: 'Operations',
      href: '/menus',
      keywords: ['daily', 'food plan'],
      icon: ClipboardList,
    },
    {
      id: 'services',
      label: 'Services',
      category: 'Operations',
      href: '/services',
      keywords: ['wifi', 'facilities'],
      icon: Wifi,
    },
    {
      id: 'assets',
      label: 'Assets',
      category: 'Operations',
      href: '/assets',
      keywords: ['inventory', 'items'],
      icon: Package,
    },
    {
      id: 'complaints',
      label: 'Complaints',
      category: 'Communication',
      href: '/complaints',
      keywords: ['issues', 'problems'],
      icon: MessageSquare,
    },
    {
      id: 'enquiries',
      label: 'Enquiries',
      category: 'Communication',
      href: '/enquiries',
      keywords: ['leads', 'prospects'],
      icon: PhoneCall,
    },
    {
      id: 'notices',
      label: 'Notices',
      category: 'Communication',
      href: '/notices',
      keywords: ['announcements', 'posts'],
      icon: Megaphone,
      featureFlag: 'noticeBoardEnabled',
    },
    {
      id: 'notifications',
      label: 'Notifications',
      category: 'Communication',
      href: '/notifications',
      keywords: ['alerts', 'push'],
      icon: Bell,
    },
    {
      id: 'visitors',
      label: 'Visitors',
      category: 'People',
      href: '/visitors',
      keywords: ['guests', 'entries'],
      icon: DoorOpen,
      featureFlag: 'visitorManagementEnabled',
    },
    {
      id: 'guardians',
      label: 'Guardians',
      category: 'People',
      href: '/guardians',
      keywords: ['parents', 'contacts'],
      icon: ShieldCheck,
      featureFlag: 'guardianPortalEnabled',
    },
    {
      id: 'leaves',
      label: 'Leaves',
      category: 'People',
      href: '/leaves',
      keywords: ['vacation', 'absence'],
      icon: CalendarClock,
      featureFlag: 'attendanceEnabled',
    },
    {
      id: 'attendance',
      label: 'Attendance',
      category: 'People',
      href: '/attendance',
      keywords: ['present', 'roll'],
      icon: CalendarCheck,
      featureFlag: 'attendanceEnabled',
    },
    {
      id: 'export',
      label: 'Export Data',
      category: 'Reports',
      href: '/export',
      keywords: ['download', 'csv', 'excel'],
      icon: FileSpreadsheet,
    },
    {
      id: 'audit-logs',
      label: 'Audit Logs',
      category: 'Reports',
      href: '/audit-logs',
      keywords: ['history', 'trail'],
      icon: ScrollText,
    },
    {
      id: 'settings',
      label: 'Settings',
      category: 'System',
      href: '/settings',
      keywords: ['preferences', 'config'],
      icon: Settings,
    },

    // Create
    {
      id: 'create-tenant',
      label: 'New Tenant',
      category: 'Create',
      href: '/tenants/new',
      keywords: ['add', 'new', 'onboard', 'resident'],
      icon: Users,
    },
    {
      id: 'create-room',
      label: 'New Room',
      category: 'Create',
      href: '/rooms/new',
      keywords: ['add', 'bed', 'accommodation'],
      icon: BedDouble,
    },
    {
      id: 'create-floor',
      label: 'New Floor',
      category: 'Create',
      href: '/floors/new',
      keywords: ['add', 'level', 'building'],
      icon: Building2,
    },
    {
      id: 'create-complaint',
      label: 'New Complaint',
      category: 'Create',
      href: '/complaints/new',
      keywords: ['file', 'issue', 'ticket'],
      icon: MessageSquare,
    },
    {
      id: 'create-invoice',
      label: 'New Invoice',
      category: 'Create',
      href: '/invoices/new',
      keywords: ['bill', 'rent', 'generate'],
      icon: Receipt,
    },
    {
      id: 'record-payment',
      label: 'Record Payment',
      category: 'Create',
      href: '/payments/new',
      keywords: ['offline', 'cash', 'upi', 'collect'],
      icon: CreditCard,
    },
    {
      id: 'create-notice',
      label: 'New Notice',
      category: 'Create',
      href: '/notices/new',
      keywords: ['announcement', 'broadcast', 'post'],
      icon: Megaphone,
      featureFlag: 'noticeBoardEnabled',
    },
    {
      id: 'create-enquiry',
      label: 'New Enquiry',
      category: 'Create',
      href: '/enquiries/new',
      keywords: ['lead', 'prospect', 'phone'],
      icon: PhoneCall,
    },
    {
      id: 'create-service',
      label: 'New Service',
      category: 'Create',
      href: '/services/new',
      keywords: ['amenity', 'facility', 'wifi'],
      icon: Wifi,
    },
    {
      id: 'create-asset',
      label: 'New Asset',
      category: 'Create',
      href: '/assets/new',
      keywords: ['inventory', 'item', 'equipment'],
      icon: Package,
    },
    {
      id: 'create-guardian',
      label: 'New Guardian',
      category: 'Create',
      href: '/guardians/new',
      keywords: ['parent', 'ward', 'contact'],
      icon: ShieldCheck,
      featureFlag: 'guardianPortalEnabled',
    },
    {
      id: 'create-visitor',
      label: 'New Visitor',
      category: 'Create',
      href: '/visitors/new',
      keywords: ['guest', 'entry', 'checkin'],
      icon: DoorOpen,
      featureFlag: 'visitorManagementEnabled',
    },
    {
      id: 'create-menu',
      label: 'New Daily Menu',
      category: 'Create',
      href: '/menus/new',
      keywords: ['food', 'breakfast', 'lunch', 'dinner'],
      icon: Utensils,
    },
    {
      id: 'create-meal',
      label: 'Record Meal Feedback',
      category: 'Create',
      href: '/meals/new',
      keywords: ['meal', 'feedback', 'food', 'rating', 'mess'],
      icon: Utensils,
      featureFlag: 'messFeedbackEnabled',
    },
    {
      id: 'create-laundry',
      label: 'New Laundry Request',
      category: 'Create',
      href: '/laundry/new',
      keywords: ['wash', 'cloth', 'clothes'],
      icon: Shirt,
      featureFlag: 'laundryEnabled',
    },
    {
      id: 'create-washing-machine',
      label: 'New Washing Machine',
      category: 'Create',
      href: '/washing-machines/new',
      keywords: ['appliance', 'washer', 'dryer'],
      icon: Shirt,
      featureFlag: 'laundryEnabled',
    },
    {
      id: 'create-electricity',
      label: 'New Electricity Reading',
      category: 'Create',
      href: '/electricity/new',
      keywords: ['meter', 'units', 'power'],
      icon: Zap,
    },
    {
      id: 'record-attendance',
      label: 'Record Attendance',
      category: 'Create',
      href: '/attendance/new',
      keywords: ['roll', 'mark', 'present'],
      icon: CalendarCheck,
      featureFlag: 'attendanceEnabled',
    },
    {
      id: 'create-leave',
      label: 'New Leave Application',
      category: 'Create',
      href: '/leaves/new',
      keywords: ['vacation', 'absence', 'time off'],
      icon: CalendarClock,
      featureFlag: 'attendanceEnabled',
    },
    {
      id: 'compose-notification',
      label: 'Broadcast Notification',
      category: 'Create',
      href: '/notifications?tab=compose',
      keywords: ['alert', 'push', 'message'],
      icon: Bell,
    },

    // Actions
    {
      id: 'toggle-theme',
      label: isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode',
      category: 'Actions',
      keywords: ['theme', 'dark', 'light', 'mode', 'appearance'],
      icon: isDark ? Sun : Moon,
      action: onToggleTheme,
    },
    {
      id: 'logout',
      label: 'Logout',
      category: 'Actions',
      keywords: ['sign out', 'exit'],
      icon: LogOut,
      action: onLogout,
    },
  ];
}

// ── Scope Chips & Entity Icons ─────────────────────────

type ScopeFilter = 'all' | SearchEntityType;

interface ScopeOption {
  value: ScopeFilter;
  label: string;
  featureFlag?: string;
}

const SCOPE_OPTIONS: ScopeOption[] = [
  { value: 'all', label: 'All' },
  { value: 'tenant', label: 'Tenants' },
  { value: 'room', label: 'Rooms' },
  { value: 'invoice', label: 'Invoices' },
  { value: 'complaint', label: 'Complaints' },
  { value: 'payment', label: 'Payments' },
  { value: 'enquiry', label: 'Enquiries' },
  { value: 'electricity', label: 'Electricity' },
  { value: 'asset', label: 'Assets' },
  { value: 'visitor', label: 'Visitors', featureFlag: 'visitorManagementEnabled' },
  { value: 'guardian', label: 'Guardians', featureFlag: 'guardianPortalEnabled' },
];

const ENTITY_ICONS: Record<SearchEntityType, LucideIcon> = {
  room: BedDouble,
  tenant: Users,
  invoice: Receipt,
  complaint: MessageSquare,
  payment: CreditCard,
  enquiry: PhoneCall,
  electricity: Zap,
  asset: Package,
  visitor: DoorOpen,
  guardian: ShieldCheck,
};

type SelectableItem =
  | { kind: 'entity'; id: string; item: SearchResultItem }
  | { kind: 'command'; id: string; command: CommandAction };

const DEBOUNCE_MS = 200;

// ── Component ──────────────────────────────────────────

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  onLogout: () => void;
}

export function CommandPalette({
  open,
  onClose,
  isDark,
  onToggleTheme,
  onLogout,
}: CommandPaletteProps) {
  const router = useRouter();
  const { data: appConfig } = useAppConfigPublic();
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [activeScope, setActiveScope] = useState<ScopeFilter>('all');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [prevOpen, setPrevOpen] = useState(open);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Same feature flag resolution as Sidebar
  const features = useMemo(() => {
    const flags = appConfig?.features;
    return {
      attendanceEnabled: flags?.attendanceEnabled ?? FEATURE_DEFAULTS.attendanceEnabled,
      laundryEnabled: flags?.laundryEnabled ?? FEATURE_DEFAULTS.laundryEnabled,
      messFeedbackEnabled: flags?.messFeedbackEnabled ?? FEATURE_DEFAULTS.messFeedbackEnabled,
      visitorManagementEnabled:
        flags?.visitorManagementEnabled ?? FEATURE_DEFAULTS.visitorManagementEnabled,
      guardianPortalEnabled: flags?.guardianPortalEnabled ?? FEATURE_DEFAULTS.guardianPortalEnabled,
      noticeBoardEnabled: flags?.noticeBoardEnabled ?? FEATURE_DEFAULTS.noticeBoardEnabled,
    };
  }, [appConfig]);

  const visibleScopes = useMemo(() => {
    return SCOPE_OPTIONS.filter((opt) => {
      if (!opt.featureFlag) return true;
      const flagKey = opt.featureFlag as keyof typeof features;
      return features[flagKey] !== false;
    });
  }, [features]);

  const effectiveScope: ScopeFilter = useMemo(() => {
    if (activeScope === 'all') return 'all';
    return visibleScopes.some((s) => s.value === activeScope) ? activeScope : 'all';
  }, [activeScope, visibleScopes]);

  // Debounce query by 200 ms before hitting GET /api/v1/search
  const trimmedQuery = query.trim();
  useEffect(() => {
    if (!open || trimmedQuery.length < 2) return;
    const timer = setTimeout(() => {
      setDebouncedQuery(trimmedQuery);
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [open, trimmedQuery]);

  const activeDebouncedQuery = trimmedQuery.length >= 2 ? debouncedQuery : '';
  const shouldSearchLive = open && activeDebouncedQuery.length >= 2;
  const searchPath = `search?q=${encodeURIComponent(activeDebouncedQuery)}`;

  const {
    data: searchData,
    isFetching: isSearchFetching,
    isError: isSearchError,
  } = useApiQuery<GlobalSearchResponse>(['global-search', activeDebouncedQuery], searchPath, {
    enabled: shouldSearchLive,
    staleTime: 15_000,
    placeholderData: (prev) => prev,
  });

  const isLiveLoading =
    trimmedQuery.length >= 2 &&
    (activeDebouncedQuery !== trimmedQuery ||
      (isSearchFetching && searchData?.query !== activeDebouncedQuery));

  const commands = useMemo(() => {
    const all = buildCommands(onToggleTheme, onLogout, isDark);
    return all.filter((cmd) => {
      if (!cmd.featureFlag) return true;
      const flagKey = cmd.featureFlag as keyof typeof features;
      return features[flagKey] !== false;
    });
  }, [onToggleTheme, onLogout, isDark, features]);

  // Filter static commands — shown only on 'all' scope
  const filteredCommands = useMemo(() => {
    if (effectiveScope !== 'all') return [];
    if (!trimmedQuery) return commands;
    const q = trimmedQuery.toLowerCase();
    return commands.filter(
      (cmd) =>
        cmd.label.toLowerCase().includes(q) ||
        cmd.category.toLowerCase().includes(q) ||
        cmd.keywords?.some((k) => k.toLowerCase().includes(q)),
    );
  }, [effectiveScope, trimmedQuery, commands]);

  // Visible live entity groups filtered by active scope & feature flags
  const liveGroups = useMemo(() => {
    if (trimmedQuery.length < 2 || !searchData?.groups) return [];
    return searchData.groups.filter((group) => {
      if (effectiveScope !== 'all' && group.type !== effectiveScope) return false;
      if (group.type === 'visitor' && !features.visitorManagementEnabled) return false;
      if (group.type === 'guardian' && !features.guardianPortalEnabled) return false;
      return group.items.length > 0;
    });
  }, [trimmedQuery.length, searchData, effectiveScope, features]);

  // Group static commands by category
  const groupedCommands = useMemo(() => {
    const groups: Record<string, CommandAction[]> = {};
    for (const cmd of filteredCommands) {
      if (!groups[cmd.category]) groups[cmd.category] = [];
      groups[cmd.category]!.push(cmd);
    }
    return groups;
  }, [filteredCommands]);

  // Unified flat list for keyboard navigation (live entities first, then static commands)
  const flatItems = useMemo<SelectableItem[]>(() => {
    const items: SelectableItem[] = [];
    for (const group of liveGroups) {
      for (const item of group.items) {
        items.push({ kind: 'entity', id: `entity:${group.type}:${item.id}`, item });
      }
    }
    for (const [, cmds] of Object.entries(groupedCommands)) {
      for (const cmd of cmds) {
        items.push({ kind: 'command', id: `cmd:${cmd.id}`, command: cmd });
      }
    }
    return items;
  }, [liveGroups, groupedCommands]);

  const flatIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    flatItems.forEach((entry, index) => {
      map.set(entry.id, index);
    });
    return map;
  }, [flatItems]);

  const safeSelectedIdx = flatItems.length === 0 ? 0 : Math.min(selectedIdx, flatItems.length - 1);

  // Reset state when opened (render-time adjustment instead of an effect)
  if (prevOpen !== open) {
    setPrevOpen(open);
    if (open) {
      setQuery('');
      setDebouncedQuery('');
      setActiveScope('all');
      setSelectedIdx(0);
    }
  }

  // Focus input after animation
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => inputRef.current?.focus(), 60);
    return () => clearTimeout(timer);
  }, [open]);

  const selectItem = useCallback(
    (entry: SelectableItem | undefined) => {
      if (!entry) return;
      if (entry.kind === 'entity') {
        router.push(entry.item.href);
      } else if (entry.command.href) {
        router.push(entry.command.href);
      } else if (entry.command.action) {
        entry.command.action();
      }
      onClose();
    },
    [router, onClose],
  );

  // Keyboard navigation
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (!open) return;

      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault();
          if (flatItems.length > 0) {
            setSelectedIdx((prev) => (prev + 1) % flatItems.length);
          }
          break;
        case 'ArrowUp':
          e.preventDefault();
          if (flatItems.length > 0) {
            setSelectedIdx((prev) => (prev - 1 + flatItems.length) % flatItems.length);
          }
          break;
        case 'Enter': {
          e.preventDefault();
          selectItem(flatItems[safeSelectedIdx]);
          break;
        }
        case 'Escape':
          e.preventDefault();
          onClose();
          break;
      }
    },
    [open, flatItems, safeSelectedIdx, selectItem, onClose],
  );

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  // Scroll selected option into view
  useEffect(() => {
    if (!listRef.current || flatItems.length === 0) return;
    const el = listRef.current.querySelector<HTMLElement>(
      `[data-option-index="${safeSelectedIdx}"]`,
    );
    el?.scrollIntoView({ block: 'nearest' });
  }, [safeSelectedIdx, flatItems.length]);

  const activeDescendantId = flatItems[safeSelectedIdx]
    ? `cp-option-${safeSelectedIdx}`
    : undefined;

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[100] flex items-start justify-center px-4 pt-[10vh] sm:pt-[12vh]">
          {/* Overlay */}
          <motion.div
            variants={modalOverlay}
            initial="hidden"
            animate="visible"
            exit="hidden"
            className="absolute inset-0 bg-black/35 backdrop-blur-sm"
            onClick={onClose}
          />

          {/* Panel */}
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Command Palette"
            variants={modalContent}
            initial="hidden"
            animate="visible"
            exit="hidden"
            className="relative z-10 flex w-full max-w-[640px] flex-col overflow-hidden rounded-xl border border-[color:var(--border-color)] bg-[color:var(--color-card-bg)] shadow-[var(--shadow-modal)]"
          >
            {/* Search input */}
            <div className="flex items-center gap-3 border-b border-b-[color:var(--border-color)] px-4 py-3.5">
              <Search
                aria-hidden="true"
                className="h-4 w-4 flex-shrink-0 text-[color:var(--color-text-muted)]"
              />
              <input
                ref={inputRef}
                type="text"
                role="combobox"
                aria-expanded="true"
                aria-controls="command-palette-listbox"
                aria-activedescendant={activeDescendantId}
                aria-autocomplete="list"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSelectedIdx(0);
                }}
                placeholder="Search rooms, tenants, invoices, or pages..."
                aria-label="Search rooms, tenants, invoices, or pages"
                className="flex-1 bg-transparent text-[15px] font-medium text-[color:var(--color-text-primary)] outline-none placeholder:text-[color:var(--color-text-muted)]"
              />
              <div className="flex items-center gap-1.5">
                <kbd className="hidden rounded border border-[color:var(--border-color)] bg-[color:var(--color-surface-50)] px-2 py-0.5 text-[11px] font-semibold text-[color:var(--color-text-muted)] sm:inline-flex">
                  Cmd+K
                </kbd>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded border border-[color:var(--border-color)] bg-[color:var(--color-surface-50)] px-2 py-0.5 text-[11px] font-semibold text-[color:var(--color-text-muted)] transition-colors hover:bg-[color:var(--color-surface-100)] hover:text-[color:var(--color-text-primary)]"
                  aria-label="Close command palette"
                >
                  ESC
                </button>
              </div>
            </div>

            {/* Scope Filter Chips */}
            <div
              role="tablist"
              aria-label="Search scope filters"
              className="flex items-center gap-2 overflow-x-auto border-b border-b-[color:var(--border-color)] bg-[color:var(--color-card-bg)] px-4 py-2.5"
            >
              {visibleScopes.map((scope) => {
                const isActive = effectiveScope === scope.value;
                return (
                  <button
                    key={scope.value}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => {
                      setActiveScope(scope.value);
                      setSelectedIdx(0);
                      inputRef.current?.focus();
                    }}
                    className={clsx(
                      'shrink-0 rounded-full border px-2.5 py-1 text-[12px] leading-4 whitespace-nowrap transition-colors duration-[var(--transition-duration)]',
                      isActive
                        ? 'border-[color:var(--color-brand-200)] bg-[color:var(--color-brand-50)] font-semibold text-[color:var(--color-brand-700)]'
                        : 'border-[color:var(--border-color)] bg-[color:var(--color-card-bg)] font-medium text-[color:var(--color-text-secondary)] hover:bg-[color:var(--color-surface-50)] hover:text-[color:var(--color-text-primary)]',
                    )}
                  >
                    {scope.label}
                  </button>
                );
              })}
            </div>

            {/* Scrollable Results List */}
            <div
              ref={listRef}
              id="command-palette-listbox"
              role="listbox"
              aria-label="Search results"
              className="max-h-[400px] divide-y divide-[color:var(--color-surface-100)] overflow-y-auto py-1.5"
            >
              {/* Skeleton Loading Rows (no spinners) */}
              {isLiveLoading && liveGroups.length === 0 && (
                <div
                  className="space-y-2 px-3 py-2"
                  aria-busy="true"
                  aria-label="Loading search results"
                >
                  <ShimmerBlock className="mx-2 h-3 w-20" />
                  {[0, 1, 2].map((idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-3 rounded-lg px-2 py-2.5"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <ShimmerBlock className="h-5 w-5 flex-shrink-0 rounded-md" />
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <ShimmerBlock className="h-3.5 w-36" />
                          <ShimmerBlock className="h-3 w-52" />
                        </div>
                      </div>
                      <ShimmerBlock className="h-5 w-14 flex-shrink-0 rounded-full" />
                    </div>
                  ))}
                </div>
              )}

              {/* Subtle error notice if live search failed */}
              {isSearchError && trimmedQuery.length >= 2 && (
                <div
                  role="status"
                  className="px-4 py-2 text-[12px] font-medium text-[color:var(--color-text-muted)]"
                >
                  Live record search is temporarily unavailable.
                </div>
              )}

              {/* Live Entity Groups */}
              {liveGroups.map((group) => {
                const Icon = ENTITY_ICONS[group.type];
                return (
                  <div
                    key={group.type}
                    className="px-2 py-1.5"
                    role="group"
                    aria-label={group.label}
                  >
                    <div className="px-2.5 py-1 text-[11px] font-semibold tracking-wider text-[color:var(--color-text-muted)] uppercase">
                      {group.label}
                    </div>
                    {group.items.map((item) => {
                      const entryKey = `entity:${group.type}:${item.id}`;
                      const flatIndex = flatIndexMap.get(entryKey) ?? -1;
                      const isSelected = flatIndex === safeSelectedIdx;

                      return (
                        <button
                          key={entryKey}
                          id={`cp-option-${flatIndex}`}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          data-option-index={flatIndex}
                          onClick={() => selectItem(flatItems[flatIndex])}
                          onMouseEnter={() => {
                            if (flatIndex >= 0) setSelectedIdx(flatIndex);
                          }}
                          className={clsx(
                            'flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2.5 text-left transition-colors duration-[var(--transition-duration)]',
                            isSelected
                              ? 'bg-[color:var(--color-brand-50)] text-[color:var(--color-brand-700)]'
                              : 'text-[color:var(--color-text-primary)] hover:bg-[color:var(--color-surface-50)]',
                          )}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <Icon
                              aria-hidden="true"
                              className={clsx(
                                'h-4 w-4 flex-shrink-0',
                                isSelected
                                  ? 'text-[color:var(--color-brand-600)]'
                                  : 'text-[color:var(--color-text-muted)]',
                              )}
                            />
                            <div className="min-w-0">
                              <div className="truncate text-[14px] font-semibold tabular-nums">
                                {item.title}
                              </div>
                              {item.subtitle && (
                                <div className="truncate text-[12px] text-[color:var(--color-text-muted)] tabular-nums">
                                  {item.subtitle}
                                </div>
                              )}
                            </div>
                          </div>
                          {item.status && (
                            <StatusBadge
                              variant={statusToVariant(item.status)}
                              label={item.statusLabel ?? item.status}
                              size="xs"
                              className="shrink-0"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                );
              })}

              {/* Static Command Groups */}
              {Object.entries(groupedCommands).map(([category, items]) => (
                <div key={category} className="px-2 py-1.5" role="group" aria-label={category}>
                  <div className="px-2.5 py-1 text-[11px] font-semibold tracking-wider text-[color:var(--color-text-muted)] uppercase">
                    {category}
                  </div>
                  {items.map((item) => {
                    const entryKey = `cmd:${item.id}`;
                    const flatIndex = flatIndexMap.get(entryKey) ?? -1;
                    const isSelected = flatIndex === safeSelectedIdx;
                    const Icon = item.icon;

                    return (
                      <button
                        key={entryKey}
                        id={`cp-option-${flatIndex}`}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        data-option-index={flatIndex}
                        onClick={() => selectItem(flatItems[flatIndex])}
                        onMouseEnter={() => {
                          if (flatIndex >= 0) setSelectedIdx(flatIndex);
                        }}
                        className={clsx(
                          'flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors duration-[var(--transition-duration)]',
                          isSelected
                            ? 'bg-[color:var(--color-brand-50)] text-[color:var(--color-brand-700)]'
                            : 'text-[color:var(--color-text-secondary)] hover:bg-[color:var(--color-surface-50)]',
                        )}
                      >
                        <Icon
                          aria-hidden="true"
                          className={clsx(
                            'h-4 w-4 flex-shrink-0',
                            isSelected
                              ? 'text-[color:var(--color-brand-600)]'
                              : 'text-[color:var(--color-text-muted)]',
                          )}
                        />
                        <span className="truncate text-[13px] font-medium">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              ))}

              {/* Empty state */}
              {!isLiveLoading && flatItems.length === 0 && (
                <div className="px-4 py-8 text-center">
                  <p className="text-[13px] font-medium text-[color:var(--color-text-muted)]">
                    {trimmedQuery.length < 2 && effectiveScope !== 'all'
                      ? `Type at least 2 characters to search ${visibleScopes.find((s) => s.value === effectiveScope)?.label.toLowerCase() ?? 'records'}`
                      : 'No results found'}
                  </p>
                </div>
              )}
            </div>

            {/* Slim Footer Bar */}
            <div className="flex items-center justify-between border-t border-t-[color:var(--border-color)] bg-[color:var(--color-surface-50)] px-4 py-2 text-[11px] font-medium text-[color:var(--color-text-muted)]">
              <div className="flex items-center gap-4">
                <span className="flex items-center gap-1">
                  <kbd className="rounded border border-[color:var(--border-color)] bg-[color:var(--color-card-bg)] px-1.5 py-0.5 text-[10px] font-semibold">
                    ↑
                  </kbd>
                  <kbd className="rounded border border-[color:var(--border-color)] bg-[color:var(--color-card-bg)] px-1.5 py-0.5 text-[10px] font-semibold">
                    ↓
                  </kbd>
                  <span>Navigate</span>
                </span>
                <span className="flex items-center gap-1">
                  <kbd className="rounded border border-[color:var(--border-color)] bg-[color:var(--color-card-bg)] px-1.5 py-0.5 text-[10px] font-semibold">
                    ↵
                  </kbd>
                  <span>Select</span>
                </span>
              </div>
              <span className="flex items-center gap-1">
                <kbd className="rounded border border-[color:var(--border-color)] bg-[color:var(--color-card-bg)] px-1.5 py-0.5 text-[10px] font-semibold">
                  ESC
                </kbd>
                <span>Close</span>
              </span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
