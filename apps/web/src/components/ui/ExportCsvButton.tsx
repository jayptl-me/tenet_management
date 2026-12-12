'use client';

import { Download, Loader2, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';

export interface ExportCsvButtonProps {
  exporting: boolean;
  onExport: () => void;
  onCancel: () => void;
  disabled?: boolean;
  size?: 'sm' | 'md';
  label?: string;
  className?: string;
}

/**
 * Shared CSV export action button with active streaming state and an inline
 * cancel control that aborts the in-flight HTTP stream.
 */
export function ExportCsvButton({
  exporting,
  onExport,
  onCancel,
  disabled = false,
  size = 'sm',
  label = 'Export CSV',
  className,
}: ExportCsvButtonProps) {
  return (
    <div className={`inline-flex items-center gap-2 ${className ?? ''}`}>
      <Button
        variant="outline"
        size={size}
        onClick={onExport}
        disabled={exporting || disabled}
        aria-busy={exporting}
      >
        {exporting ? (
          <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
        ) : (
          <Download className="h-4 w-4" />
        )}
        <span>{exporting ? 'Exporting...' : label}</span>
      </Button>
      {exporting && (
        <Button variant="ghost" size={size} onClick={onCancel} aria-label="Cancel CSV export">
          <X className="h-4 w-4" />
          <span>Cancel</span>
        </Button>
      )}
    </div>
  );
}
