'use client';

import { Download } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { DateRangePicker } from '@/components/ui/DateRangePicker';
import { FilterChips } from '@/components/ui/FilterChips';
import { METHOD_FILTERS, STATUS_TABS, TYPE_FILTERS } from './types';

interface PaymentsToolbarProps {
  methodFilter: string;
  typeFilter: string;
  statusFilter: string;
  fromDate: string;
  toDate: string;
  debouncedSearch: string;
  canExport: boolean;
  onMethodChange: (val: string) => void;
  onTypeChange: (val: string) => void;
  onStatusClear: () => void;
  onFromDateChange: (val: string) => void;
  onToDateChange: (val: string) => void;
  onSearchClear: () => void;
  onExportCsv: () => void;
  onClearAll: () => void;
}

export function PaymentsToolbar({
  methodFilter,
  typeFilter,
  statusFilter,
  fromDate,
  toDate,
  debouncedSearch,
  canExport,
  onMethodChange,
  onTypeChange,
  onStatusClear,
  onFromDateChange,
  onToDateChange,
  onSearchClear,
  onExportCsv,
  onClearAll,
}: PaymentsToolbarProps) {
  const chips = [
    ...(methodFilter
      ? [
          {
            key: 'method',
            label: 'Method',
            value: METHOD_FILTERS.find((m) => m.value === methodFilter)?.label ?? methodFilter,
            onRemove: () => onMethodChange(''),
          },
        ]
      : []),
    ...(typeFilter
      ? [
          {
            key: 'type',
            label: 'Type',
            value: TYPE_FILTERS.find((t) => t.value === typeFilter)?.label ?? typeFilter,
            onRemove: () => onTypeChange(''),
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
    ...(fromDate
      ? [{ key: 'from', label: 'From', value: fromDate, onRemove: () => onFromDateChange('') }]
      : []),
    ...(toDate
      ? [{ key: 'to', label: 'To', value: toDate, onRemove: () => onToDateChange('') }]
      : []),
    ...(debouncedSearch
      ? [{ key: 'search', label: 'Search', value: debouncedSearch, onRemove: onSearchClear }]
      : []),
  ];

  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="w-40">
        <Select
          aria-label="Filter by method"
          options={METHOD_FILTERS}
          value={methodFilter}
          onChange={(e) => onMethodChange(e.target.value)}
        />
      </div>
      <div className="w-40">
        <Select
          aria-label="Filter by type"
          options={TYPE_FILTERS}
          value={typeFilter}
          onChange={(e) => onTypeChange(e.target.value)}
        />
      </div>
      <DateRangePicker
        fromDate={fromDate}
        toDate={toDate}
        onFromChange={onFromDateChange}
        onToChange={onToDateChange}
        compact
      />
      <Button variant="outline" onClick={onExportCsv} disabled={!canExport}>
        <Download className="h-4 w-4" />
        Export CSV
      </Button>
      <FilterChips chips={chips} onClearAll={onClearAll} />
    </div>
  );
}
