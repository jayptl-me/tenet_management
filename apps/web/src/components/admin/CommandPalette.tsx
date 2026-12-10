'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { clsx } from 'clsx';
import {
  Search,
  LayoutDashboard,
  Users,
  User,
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
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import type {
  IApiSuccess,
  ISearchGroup,
  ISearchResponseData,
  ISearchResultItem,
  SearchEntityType,
} from '@pg/types';
import { modalOverlay, modalContent } from '@/lib/animations';
import { api } from '@/lib/api';
import { useAppConfigPublic } from '@/hooks/useAppConfig';
import { ShimmerBlock } from '@/components/ui/Skeleton';
import { StatusBadge, statusToVariant } from '@/components/ui/StatusBadge';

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

type FilterTabId = 'all' | SearchEntityType | 'commands';

interface FilterTab {
  id: FilterTabId;
  label: string;
  featureFlag?: keyof typeof FEATURE_DEFAULTS;
}

type SelectableItem =
  | {
      kind: 'record';
      key: string;
      record: ISearchResultItem;
    }
  | {
      kind: 'command';
      key: string;
      command: CommandAction;
    };

// Matches Sidebar FEATURE_DEFAULTS
const FEATURE_DEFAULTS: Record<string, boolean> = {
  attendanceEnabled: false,
  laundryEnabled: true,
  messFeedbackEnabled: true,
  visitorManagementEnabled: true,
  guardianPortalEnabled: true,
  noticeBoardEnabled: true,
};

const FILTER_TABS: FilterTab[] = [
  { id: 'all', label: 'All' },
  { id: 'tenants', label: 'Tenants' },
  { id: 'rooms', label: 'Rooms' },
  { id: 'invoices', label: 'Invoices' },
  { id: 'payments', label: 'Payments' },
  { id: 'complaints', label: 'Complaints' },
  { id: 'enquiries', label: 'Enquiries' },
  { id: 'guardians', label: 'Guardians', featureFlag: 'guardianPortalEnabled' },
  { id: 'commands', label: 'Commands' },
];

const ENTITY_ICONS: Record<SearchEntityType, LucideIcon> = {
  tenants: User,
  rooms: BedDouble,
  invoices: Receipt,
  payments: CreditCard,
  complaints: MessageSquare,
  enquiries: PhoneCall,
  guardians: ShieldCheck,
};

const SEARCH_DEBOUNCE_MS = 200;

function formatBadgeLabel(badge: string): string {
  return badge
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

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

// ── Skeleton Loading Rows ──────────────────────────────

function SearchSkeletonRows() {
  return (
    <div className="space-y-1.5 px-1 py-1" role="status" aria-label="Searching records">
      <ShimmerBlock className="mx-2 my-1 h-3 w-20" />
      {[0, 1, 2].map((idx) => (
        <div key={idx} className="flex items-center justify-between gap-3 rounded-lg px-2.5 py-2">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <ShimmerBlock className="h-8 w-8 shrink-0 rounded-lg" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <ShimmerBlock className="h-3.5 w-40" />
              <ShimmerBlock className="h-3 w-56" />
            </div>
          </div>
          <ShimmerBlock className="h-5 w-14 shrink-0 rounded-full" />
        </div>
      ))}
    </div>
  );
}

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
  const prefersReducedMotion = useReducedMotion();
  const { data: appConfig } = useAppConfigPublic();

  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState<FilterTabId>('all');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [prevOpen, setPrevOpen] = useState(open);

  const [liveState, setLiveState] = useState<{
    key: string | null;
    groups: ISearchGroup[];
    error: string | null;
  }>({ key: null, groups: [], error: null });

  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const requestSeqRef = useRef(0);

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

  const visibleTabs = useMemo(
    () =>
      FILTER_TABS.filter((tab) => {
        if (!tab.featureFlag) return true;
        return features[tab.featureFlag as keyof typeof features] !== false;
      }),
    [features],
  );

  const commands = useMemo(() => {
    const all = buildCommands(onToggleTheme, onLogout, isDark);
    return all.filter((cmd) => {
      if (!cmd.featureFlag) return true;
      const flagKey = cmd.featureFlag as keyof typeof features;
      return features[flagKey] !== false;
    });
  }, [onToggleTheme, onLogout, isDark, features]);

  const trimmedQuery = query.trim();
  const hasLiveQuery = trimmedQuery.length >= 2;
  const searchKey =
    open && hasLiveQuery && activeTab !== 'commands' ? `${trimmedQuery}::${activeTab}` : null;
  const isSearching = searchKey !== null && liveState.key !== searchKey;
  const liveGroups = useMemo(
    () => (searchKey !== null && liveState.key === searchKey ? liveState.groups : []),
    [searchKey, liveState],
  );
  const searchError = searchKey !== null && liveState.key === searchKey ? liveState.error : null;

  // Filter static commands client-side
  const filteredCommands = useMemo(() => {
    if (!trimmedQuery) return commands;
    const q = trimmedQuery.toLowerCase();
    return commands.filter(
      (cmd) =>
        cmd.label.toLowerCase().includes(q) ||
        cmd.category.toLowerCase().includes(q) ||
        cmd.keywords?.some((k) => k.toLowerCase().includes(q)),
    );
  }, [trimmedQuery, commands]);

  // Reset state when opened (render-time adjustment instead of an effect)
  if (prevOpen !== open) {
    setPrevOpen(open);
    if (open) {
      setQuery('');
      setActiveTab('all');
      setSelectedIdx(0);
      setLiveState({ key: null, groups: [], error: null });
    }
  }

  // Focus input after open
  useEffect(() => {
    if (!open) return;
    const delay = prefersReducedMotion ? 0 : 80;
    const timer = setTimeout(() => inputRef.current?.focus(), delay);
    return () => clearTimeout(timer);
  }, [open, prefersReducedMotion]);

  // Debounced live search with AbortController
  useEffect(() => {
    if (!searchKey) return;

    const seq = ++requestSeqRef.current;
    const controller = new AbortController();

    const timer = setTimeout(() => {
      const searchParams: Record<string, string> = {
        q: trimmedQuery,
        limit: '5',
      };
      if (activeTab !== 'all') {
        searchParams.types = activeTab;
      }

      api
        .get('search', { searchParams, signal: controller.signal })
        .json<IApiSuccess<ISearchResponseData>>()
        .then((res) => {
          if (requestSeqRef.current !== seq) return;
          setLiveState({
            key: searchKey,
            groups: res.data?.groups ?? [],
            error: null,
          });
          setSelectedIdx(0);
        })
        .catch((err: unknown) => {
          if (controller.signal.aborted || requestSeqRef.current !== seq) return;
          if (err instanceof DOMException && err.name === 'AbortError') return;
          setLiveState({
            key: searchKey,
            groups: [],
            error: 'Could not load live records. Static commands remain available.',
          });
        });
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchKey, trimmedQuery, activeTab]);

  // Visible live groups after tab + feature flag filtering
  const visibleLiveGroups = useMemo(() => {
    if (!hasLiveQuery || activeTab === 'commands') return [];
    return liveGroups.filter((group) => {
      if (group.type === 'guardians' && features.guardianPortalEnabled === false) {
        return false;
      }
      if (activeTab !== 'all' && group.type !== activeTab) {
        return false;
      }
      return group.items.length > 0;
    });
  }, [hasLiveQuery, activeTab, liveGroups, features.guardianPortalEnabled]);

  // Whether static commands should be rendered under the active tab
  const showCommands = activeTab === 'all' || activeTab === 'commands';

  // Group static commands: single "Commands" group during live search in "All" tab,
  // or by original category when browsing commands directly.
  const groupedCommands = useMemo(() => {
    if (!showCommands || filteredCommands.length === 0) return [];
    if (hasLiveQuery && activeTab === 'all') {
      return [{ label: 'Commands', items: filteredCommands }];
    }
    const map = new Map<string, CommandAction[]>();
    for (const cmd of filteredCommands) {
      const list = map.get(cmd.category);
      if (list) {
        list.push(cmd);
      } else {
        map.set(cmd.category, [cmd]);
      }
    }
    return Array.from(map.entries()).map(([label, items]) => ({ label, items }));
  }, [showCommands, filteredCommands, hasLiveQuery, activeTab]);

  // Flattened list of all visible selectable items (for unified keyboard navigation)
  const selectableItems = useMemo<SelectableItem[]>(() => {
    const items: SelectableItem[] = [];
    for (const group of visibleLiveGroups) {
      for (const record of group.items) {
        items.push({
          kind: 'record',
          key: `record:${record.type}:${record.id}`,
          record,
        });
      }
    }
    for (const group of groupedCommands) {
      for (const command of group.items) {
        items.push({
          kind: 'command',
          key: `command:${command.id}`,
          command,
        });
      }
    }
    return items;
  }, [visibleLiveGroups, groupedCommands]);

  // Index lookup map for O(1) index resolution during render
  const itemIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    selectableItems.forEach((item, index) => {
      map.set(item.key, index);
    });
    return map;
  }, [selectableItems]);

  const effectiveSelectedIdx =
    selectableItems.length === 0 ? -1 : Math.min(selectedIdx, selectableItems.length - 1);

  const activeItemId =
    effectiveSelectedIdx >= 0 ? `cmd-palette-item-${effectiveSelectedIdx}` : undefined;

  const executeItem = useCallback(
    (item: SelectableItem) => {
      if (item.kind === 'record') {
        router.push(item.record.href);
      } else if (item.command.href) {
        router.push(item.command.href);
      } else if (item.command.action) {
        item.command.action();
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
          if (selectableItems.length > 0) {
            setSelectedIdx((prev) => (prev + 1) % selectableItems.length);
          }
          break;
        case 'ArrowUp':
          e.preventDefault();
          if (selectableItems.length > 0) {
            setSelectedIdx((prev) => (prev - 1 + selectableItems.length) % selectableItems.length);
          }
          break;
        case 'Enter': {
          const active =
            effectiveSelectedIdx >= 0 ? selectableItems[effectiveSelectedIdx] : undefined;
          if (active) {
            e.preventDefault();
            executeItem(active);
          }
          break;
        }
        case 'Escape':
          e.preventDefault();
          onClose();
          break;
      }
    },
    [open, selectableItems, effectiveSelectedIdx, executeItem, onClose],
  );

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  // Scroll selected item into view
  useEffect(() => {
    if (!listRef.current || effectiveSelectedIdx < 0) return;
    const el = listRef.current.querySelector<HTMLElement>(
      `[data-selectable-index="${effectiveSelectedIdx}"]`,
    );
    el?.scrollIntoView({ block: 'nearest' });
  }, [effectiveSelectedIdx]);

  const overlayVariants = prefersReducedMotion
    ? {
        hidden: { opacity: 0 },
        visible: { opacity: 1, transition: { duration: 0.01 } },
        exit: { opacity: 0, transition: { duration: 0.01 } },
      }
    : modalOverlay;

  const panelVariants = prefersReducedMotion
    ? {
        hidden: { opacity: 0 },
        visible: { opacity: 1, transition: { duration: 0.01 } },
        exit: { opacity: 0, transition: { duration: 0.01 } },
      }
    : modalContent;

  const activeTabLabel = visibleTabs.find((t) => t.id === activeTab)?.label ?? 'records';

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[100] flex items-start justify-center px-4 pt-[12vh]">
          {/* Backdrop */}
          <motion.div
            variants={overlayVariants}
            initial="hidden"
            animate="visible"
            exit="hidden"
            className="absolute inset-0 bg-black/35 backdrop-blur-sm"
            onClick={onClose}
          />

          {/* Command Palette Modal */}
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Command Palette"
            variants={panelVariants}
            initial="hidden"
            animate="visible"
            exit="hidden"
            className="relative z-10 flex w-full max-w-[640px] flex-col overflow-hidden rounded-xl border border-[color:var(--border-color)] bg-[color:var(--color-card-bg)] shadow-[var(--shadow-modal)]"
          >
            {/* Top Search Bar */}
            <div className="flex items-center gap-3 border-b border-b-[color:var(--border-color)] px-4 py-3.5">
              <Search
                aria-hidden="true"
                className="h-4 w-4 shrink-0 text-[color:var(--color-text-muted)]"
              />
              <input
                ref={inputRef}
                type="text"
                role="combobox"
                aria-expanded={open}
                aria-controls="command-palette-results"
                aria-activedescendant={activeItemId}
                aria-autocomplete="list"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSelectedIdx(0);
                }}
                placeholder="Search rooms, tenants, invoices, or commands..."
                aria-label="Search rooms, tenants, invoices, or commands"
                className="flex-1 bg-transparent text-[15px] font-medium text-[color:var(--color-text-primary)] outline-none placeholder:text-[color:var(--color-text-muted)]"
              />
              <div className="flex shrink-0 items-center gap-1.5">
                <kbd className="hidden h-6 items-center gap-0.5 rounded border border-[color:var(--border-color)] bg-[color:var(--color-surface-50)] px-1.5 text-[11px] font-semibold text-[color:var(--color-text-muted)] sm:inline-flex">
                  ⌘K
                </kbd>
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex h-6 items-center rounded border border-[color:var(--border-color)] bg-[color:var(--color-surface-50)] px-1.5 text-[11px] font-semibold text-[color:var(--color-text-muted)] transition-colors hover:text-[color:var(--color-text-primary)]"
                  aria-label="Close command palette"
                >
                  ESC
                </button>
              </div>
            </div>

            {/* Category Filter Tabs */}
            <div
              role="tablist"
              aria-label="Filter search results"
              className="flex flex-wrap items-center gap-1 border-b border-b-[color:var(--border-color)] px-4 py-2"
            >
              {visibleTabs.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => {
                      setActiveTab(tab.id);
                      setSelectedIdx(0);
                      inputRef.current?.focus();
                    }}
                    className={clsx(
                      'shrink-0 rounded-full px-2 py-1 text-xs font-medium transition-colors',
                      isActive
                        ? 'bg-[color:var(--color-brand-50)] font-semibold text-[color:var(--color-brand-700)]'
                        : 'text-[color:var(--color-text-muted)] hover:bg-[color:var(--color-surface-50)] hover:text-[color:var(--color-text-primary)]',
                    )}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Scrollable Grouped Results List */}
            <div
              id="command-palette-results"
              ref={listRef}
              role="listbox"
              aria-label="Search results"
              className="flex max-h-[380px] flex-col gap-3 overflow-y-auto p-2"
            >
              {/* Live Search Skeleton */}
              {isSearching && <SearchSkeletonRows />}

              {/* Live Search Error Banner */}
              {searchError && !isSearching && (
                <div
                  role="status"
                  className="mx-1 rounded-lg border border-[color:var(--border-color)] bg-[color:var(--color-surface-50)] px-3 py-2 text-xs text-[color:var(--color-text-muted)]"
                >
                  {searchError}
                </div>
              )}

              {/* Live Record Groups */}
              {!isSearching &&
                visibleLiveGroups.map((group) => {
                  const Icon = ENTITY_ICONS[group.type];
                  return (
                    <div key={group.type} className="flex flex-col gap-0.5">
                      <div className="px-2.5 py-1 text-[11px] font-semibold tracking-wider text-[color:var(--color-text-muted)] uppercase">
                        {group.label}
                      </div>
                      {group.items.map((record) => {
                        const key = `record:${record.type}:${record.id}`;
                        const flatIndex = itemIndexMap.get(key) ?? -1;
                        const isSelected = flatIndex === effectiveSelectedIdx;
                        return (
                          <button
                            key={key}
                            id={`cmd-palette-item-${flatIndex}`}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            data-selectable-index={flatIndex}
                            onClick={() => executeItem({ kind: 'record', key, record })}
                            onMouseEnter={() => setSelectedIdx(flatIndex)}
                            className={clsx(
                              'flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition-colors',
                              isSelected
                                ? 'bg-[color:var(--color-brand-50)] text-[color:var(--color-brand-700)]'
                                : 'text-[color:var(--color-text-primary)] hover:bg-[color:var(--color-surface-50)]',
                            )}
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <div
                                className={clsx(
                                  'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                                  isSelected
                                    ? 'border border-[color:var(--border-color)] bg-[color:var(--color-card-bg)] text-[color:var(--color-brand-600)]'
                                    : 'bg-[color:var(--color-surface-50)] text-[color:var(--color-text-muted)]',
                                )}
                              >
                                <Icon className="h-4 w-4" aria-hidden="true" />
                              </div>
                              <div className="flex min-w-0 flex-col">
                                <span className="truncate text-[13.5px] font-medium text-[color:var(--color-text-primary)]">
                                  {record.title}
                                </span>
                                {record.subtitle && (
                                  <span className="truncate text-xs text-[color:var(--color-text-muted)]">
                                    {record.subtitle}
                                  </span>
                                )}
                              </div>
                            </div>
                            {record.badge && (
                              <StatusBadge
                                variant={statusToVariant(record.badge)}
                                label={formatBadgeLabel(record.badge)}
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
              {groupedCommands.map((group) => (
                <div key={group.label} className="flex flex-col gap-0.5">
                  <div className="px-2.5 py-1 text-[11px] font-semibold tracking-wider text-[color:var(--color-text-muted)] uppercase">
                    {group.label}
                  </div>
                  {group.items.map((cmd) => {
                    const key = `command:${cmd.id}`;
                    const flatIndex = itemIndexMap.get(key) ?? -1;
                    const isSelected = flatIndex === effectiveSelectedIdx;
                    const Icon = cmd.icon;
                    return (
                      <button
                        key={key}
                        id={`cmd-palette-item-${flatIndex}`}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        data-selectable-index={flatIndex}
                        onClick={() => executeItem({ kind: 'command', key, command: cmd })}
                        onMouseEnter={() => setSelectedIdx(flatIndex)}
                        className={clsx(
                          'flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition-colors',
                          isSelected
                            ? 'bg-[color:var(--color-brand-50)] text-[color:var(--color-brand-700)]'
                            : 'text-[color:var(--color-text-secondary)] hover:bg-[color:var(--color-surface-50)]',
                        )}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div
                            className={clsx(
                              'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                              isSelected
                                ? 'border border-[color:var(--border-color)] bg-[color:var(--color-card-bg)] text-[color:var(--color-brand-600)]'
                                : 'bg-[color:var(--color-surface-50)] text-[color:var(--color-text-muted)]',
                            )}
                          >
                            <Icon className="h-4 w-4" aria-hidden="true" />
                          </div>
                          <span className="truncate text-[13.5px] font-medium text-[color:var(--color-text-primary)]">
                            {cmd.label}
                          </span>
                        </div>
                        <span className="shrink-0 text-[11px] font-medium text-[color:var(--color-text-muted)]">
                          {cmd.category}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ))}

              {/* Prompt when an entity tab is selected with < 2 chars */}
              {!isSearching && !hasLiveQuery && activeTab !== 'all' && activeTab !== 'commands' && (
                <div className="px-3 py-8 text-center">
                  <p className="text-[13px] font-medium text-[color:var(--color-text-muted)]">
                    Type at least 2 characters to search {activeTabLabel.toLowerCase()}
                  </p>
                </div>
              )}

              {/* Empty state */}
              {!isSearching &&
                selectableItems.length === 0 &&
                (hasLiveQuery || activeTab === 'all' || activeTab === 'commands') && (
                  <div className="px-3 py-8 text-center">
                    <p className="text-[13px] font-medium text-[color:var(--color-text-muted)]">
                      No matching {activeTab === 'all' ? 'records or commands' : activeTabLabel.toLowerCase()} found
                    </p>
                  </div>
                )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between border-t border-t-[color:var(--border-color)] bg-[color:var(--color-surface-50)] px-4 py-2.5 text-[11px] font-medium text-[color:var(--color-text-muted)]">
              <div className="flex items-center gap-4">
                <span className="flex items-center gap-1">
                  <kbd className="rounded border border-[color:var(--border-color)] bg-[color:var(--color-card-bg)] px-1 py-0.5 text-[10px]">
                    ↑↓
                  </kbd>
                  Navigate
                </span>
                <span className="flex items-center gap-1">
                  <kbd className="rounded border border-[color:var(--border-color)] bg-[color:var(--color-card-bg)] px-1 py-0.5 text-[10px]">
                    ↵
                  </kbd>
                  Select
                </span>
                <span className="flex items-center gap-1">
                  <kbd className="rounded border border-[color:var(--border-color)] bg-[color:var(--color-card-bg)] px-1 py-0.5 text-[10px]">
                    ESC
                  </kbd>
                  Close
                </span>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
