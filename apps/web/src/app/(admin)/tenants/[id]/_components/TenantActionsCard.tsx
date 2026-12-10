'use client';

import {
  LogOut,
  MessageCircle,
  Copy,
  FileText,
  RotateCcw,
  Printer,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { DetailCard } from '@/components/ui/DetailCard';
import { ResourceSelect } from '@/components/ui/ResourceSelect';
import { OccupancyBedPicker } from '@/components/ui/OccupancyBedPicker';
import { generateWhatsAppUrl, copyToClipboard } from '@/lib/whatsapp';
import type { RoomOption, TenantDetail } from './types';

interface TenantActionsCardProps {
  tenant: TenantDetail;
  statementLoading: boolean;
  downloadingPolicePdf: boolean;
  reinstating: boolean;
  showReinstatePlacement: boolean;
  reinstateRoomId: string;
  reinstateBedId: string;
  reinstateError: string;
  onDownloadStatement: () => void;
  onDownloadPolicePdf: () => void;
  onCheckoutClick: () => void;
  onReinstate: (body?: { roomId?: string; bedId?: string }) => void;
  onReinstateRoomChange: (val: string) => void;
  onReinstateBedChange: (val: string) => void;
  onCancelReinstatePlacement: () => void;
}

export function TenantActionsCard({
  tenant,
  statementLoading,
  downloadingPolicePdf,
  reinstating,
  showReinstatePlacement,
  reinstateRoomId,
  reinstateBedId,
  reinstateError,
  onDownloadStatement,
  onDownloadPolicePdf,
  onCheckoutClick,
  onReinstate,
  onReinstateRoomChange,
  onReinstateBedChange,
  onCancelReinstatePlacement,
}: TenantActionsCardProps) {
  return (
    <DetailCard title="Actions" icon={<MessageCircle />}>
      <div className="flex flex-wrap gap-3">
        <Button
          variant="primary"
          onClick={() => {
            const p = tenant.user?.phone ?? '';
            window.open(
              generateWhatsAppUrl(
                p,
                `Hi ${tenant.user?.name ?? 'Tenant'}, regarding your stay...`,
              ),
              '_blank',
              'noopener,noreferrer',
            );
          }}
          disabled={!tenant.user?.phone}
        >
          <MessageCircle className="h-4 w-4" /> WhatsApp
        </Button>
        <Button
          variant="outline"
          onClick={() =>
            copyToClipboard(
              `${tenant.user?.name ?? 'Tenant'} | ${tenant.user?.phone ?? ''} | Room ${tenant.room?.roomNumber ?? 'N/A'} | Bed ${tenant.bedId}`,
            )
          }
        >
          <Copy className="h-4 w-4" /> Copy Info
        </Button>
        <Button variant="outline" loading={statementLoading} onClick={onDownloadStatement}>
          <Printer className="h-4 w-4" /> Statement of Account
        </Button>
        <Button variant="outline" loading={downloadingPolicePdf} onClick={onDownloadPolicePdf}>
          <FileText className="h-4 w-4 text-(--color-brand-600)" /> Police Verification Form
        </Button>
        {tenant.isActive && (
          <Button variant="danger" onClick={onCheckoutClick}>
            <LogOut className="h-4 w-4" /> Check Out
          </Button>
        )}
        {!tenant.isActive && (
          <Button
            variant="primary"
            loading={reinstating && !showReinstatePlacement}
            onClick={() => onReinstate()}
          >
            <RotateCcw className="h-4 w-4" /> Reinstate
          </Button>
        )}
      </div>

      {!tenant.isActive && (showReinstatePlacement || reinstateError) && (
        <div className="mt-4 space-y-3 rounded-(--radius-lg) border border-(--border-color) bg-(--color-field-bg) p-4">
          {reinstateError && (
            <p className="text-13 font-semibold text-(--color-danger-700)">{reinstateError}</p>
          )}
          {showReinstatePlacement && (
            <>
              <p className="text-sm font-bold text-(--color-text-primary)">
                Place on a different bed
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <ResourceSelect
                  label="Room"
                  endpoint="rooms?isActive=true"
                  value={reinstateRoomId}
                  onChange={onReinstateRoomChange}
                  placeholder="Select room..."
                  valueKey="_id"
                  labelKey={(item) => {
                    const r = item as unknown as RoomOption;
                    return `Room ${r.roomNumber} - ${r.floor?.label ?? '?'}`;
                  }}
                  sublabelFn={(item) => {
                    const r = item as unknown as RoomOption;
                    return `Rs ${r.monthlyRent}/mo · ${r.sharingType} sharing`;
                  }}
                  dataPath="data"
                />
                <OccupancyBedPicker
                  roomId={reinstateRoomId || null}
                  value={reinstateBedId}
                  onChange={onReinstateBedChange}
                  label="Bed"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  loading={reinstating}
                  disabled={!reinstateRoomId || !reinstateBedId}
                  onClick={() =>
                    onReinstate({
                      roomId: reinstateRoomId,
                      bedId: reinstateBedId,
                    })
                  }
                >
                  <RotateCcw className="h-4 w-4" /> Reinstate to selected bed
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={reinstating}
                  onClick={onCancelReinstatePlacement}
                >
                  Cancel
                </Button>
              </div>
            </>
          )}
        </div>
      )}
    </DetailCard>
  );
}
