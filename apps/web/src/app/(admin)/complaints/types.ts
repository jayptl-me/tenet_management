import type { PopulatedTenantRef } from '@/lib/api-shapes';

export interface ComplaintDetail {
  _id: string;
  title: string;
  description: string;
  category: string;
  priority: string;
  status: string;
  adminNotes?: string;
  photos?: string[];
  /** API mapComplaint shape */
  tenant?: PopulatedTenantRef & {
    _id?: string;
    bedId?: string | null;
    user?: { name?: string; email?: string; phone?: string };
    room?: { roomNumber?: string; floor?: { label?: string } | null };
  };
  /** Legacy / dual-read shape */
  tenantId?: PopulatedTenantRef & { bedId?: string | null };
  resolvedAt?: string;
  createdAt: string;
  updatedAt?: string;
}
