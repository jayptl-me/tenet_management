'use client';

import { DatePicker } from '@/components/ui/DatePicker';
import { ResourceSelect } from '@/components/ui/ResourceSelect';
import { FilterChips } from '@/components/ui/FilterChips';
import { tenantLabel } from '@/lib/resource-select-presets';
import { STATUS_TABS } from './types';

interface InvoicesToolbarProps {
  monthFilter: string;
  tenantFilter: string;
  tenantFilterLabel: string;
  statusFilter: string;
  debouncedSearch: string;
  onMonthChange: (val: string) => void;
  onTenantChange: (val: string) => void;
  onStatusClear: () => void;
  onSearchClear: () => void;
  onClearAll: () => void;
}

export function InvoicesToolbar({
  monthFilter,
  tenantFilter,
  tenantFilterLabel,
  statusFilter,
  debouncedSearch,
  onMonthChange,
  onTenantChange,
  onStatusClear,
  onSearchClear,
  onClearAll,
}: InvoicesToolbarProps) {
  const chips = [
    ...(monthFilter
      ? [{ key: 'month', label: 'Month', value: monthFilter, onRemove: () => onMonthChange('') }]
      : []),
    ...(tenantFilter
      ? [
          {
            key: 'tenant',
            label: 'Tenant',
            value: tenantFilterLabel || tenantFilter,
            onRemove: () => onTenantChange(''),
          },
        ]
      : []),
    ...(statusFilter
      ? [
          {
            key: 'status',
            label: 'Status',
            value: STATUS_TABS.find((s) => s.key === statusFilter)?.label ?? statusFilter,
            onRemove: onStatusClear,
          },
        ]
      : []),
    ...(debouncedSearch
      ? [{ key: 'search', label: 'Search', value: debouncedSearch, onRemove: onSearchClear }]
      : []),
  ];

  return (
    <div className="flex flex-wrap items-center gap-3">
      <DatePicker
        type="month"
        aria-label="Filter by month"
        value={monthFilter}
        onChange={onMonthChange}
        className="w-[170px]"
      />
      <ResourceSelect
        endpoint="tenants"
        value={tenantFilter}
        onChange={onTenantChange}
        placeholder="All Tenants"
        valueKey="_id"
        labelKey={tenantLabel}
        dataPath="data"
        className="w-[220px]"
      />
      <FilterChips chips={chips} onClearAll={onClearAll} />
    </div>
  );
}
