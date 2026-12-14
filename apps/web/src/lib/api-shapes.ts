/**
 * Adapters for API response shapes where population uses FK field names
 * (tenantId.userId) rather than virtual names (tenant.user).
 */

export interface PopulatedUser {
  name?: string;
  email?: string;
  phone?: string;
}

export interface PopulatedRoom {
  roomNumber?: string;
  floorId?: string | { _id?: string; label?: string; floorNumber?: number } | null;
  floor?: { _id?: string; label?: string; floorNumber?: number } | null;
  _id?: string;
  id?: string;
}

export interface PopulatedTenantRef {
  _id?: string;
  id?: string;
  bedId?: string | null;
  userId?: PopulatedUser;
  user?: PopulatedUser;
  roomId?: PopulatedRoom;
  room?: PopulatedRoom;
}

export interface TenantDuesInvoice {
  _id: string;
  invoiceNumber?: string;
  month?: string;
  totalAmount?: number;
  paidAmount?: number;
  remaining?: number | null;
  status?: string;
  dueDate?: string | null;
}

export interface TenantDues {
  totalDue?: number;
  unpaidInvoices?: TenantDuesInvoice[];
  electricityDues?: number;
  depositHeld?: number;
  pendingPayments?: number;
  checkedOut?: boolean;
}

export interface FloorRow {
  _id: string;
  label?: string;
  floorNumber?: number;
}

export interface RoomsStats {
  totalRooms: number;
  activeRooms: number;
  totalBeds: number;
  occupiedBeds: number;
  vacantBeds: number;
  occupancyPct: number;
  potentialRent: number;
}

export interface TenantRow {
  _id: string;
  user?: { _id?: string; name?: string; email?: string; phone?: string } | null;
  room?: {
    _id?: string;
    roomNumber?: string;
    floor?: { label?: string; floorNumber?: number } | null;
  } | null;
  bedId?: string | null;
  monthlyRent?: number;
  isActive?: boolean;
  moveInDate?: string | null;
  moveOutDate?: string | null;
}

export function tenantDisplayName(tenant: PopulatedTenantRef | string | null | undefined): string {
  if (!tenant || typeof tenant === 'string') return 'N/A';
  return tenant.userId?.name ?? tenant.user?.name ?? 'N/A';
}

export function tenantRoomNumber(tenant: PopulatedTenantRef | string | null | undefined): string {
  if (!tenant || typeof tenant === 'string') return 'N/A';
  return tenant.roomId?.roomNumber ?? tenant.room?.roomNumber ?? 'N/A';
}

export function tenantBedId(tenant: PopulatedTenantRef | string | null | undefined): string {
  if (!tenant || typeof tenant === 'string') return '';
  return tenant.bedId ?? '';
}

export function tenantFloorLabel(tenant: PopulatedTenantRef | string | null | undefined): string {
  if (!tenant || typeof tenant === 'string') return '';
  const floor =
    tenant.roomId?.floor ??
    (typeof tenant.roomId?.floorId === 'object' ? tenant.roomId.floorId : undefined) ??
    tenant.room?.floor;
  if (!floor || typeof floor === 'string') return '';
  return floor.label ?? (floor.floorNumber != null ? `Floor ${floor.floorNumber}` : '');
}

export function tenantIdOf(tenant: PopulatedTenantRef | string | null | undefined): string {
  if (!tenant) return '';
  if (typeof tenant === 'string') return tenant;
  return String(tenant._id ?? tenant.id ?? '');
}

export function invoiceIdOf(
  invoice: { _id?: string; id?: string } | string | null | undefined,
): string {
  if (!invoice) return '';
  if (typeof invoice === 'string') return invoice;
  return String(invoice._id ?? invoice.id ?? '');
}

/** Extract HH:mm from ISO datetime or pass through if already HH:mm. */
export function toTimeInputValue(value: string | Date | null | undefined): string {
  if (!value) return '';
  const s = String(value);
  if (/^\d{2}:\d{2}$/.test(s)) return s;
  if (/^\d{2}:\d{2}:\d{2}/.test(s)) return s.slice(0, 5);
  try {
    const d = new Date(s);
    if (Number.isNaN(d.getTime())) return '';
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  } catch {
    return '';
  }
}
