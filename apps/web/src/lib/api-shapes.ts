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
    tenant.room?.floor ??
    (typeof tenant.room?.floorId === 'object' ? tenant.room.floorId : undefined);
  if (!floor || typeof floor === 'string') return '';
  return floor.label || (floor.floorNumber != null ? `Floor ${floor.floorNumber}` : '');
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

/** Extract HH:mm from ISO datetime or pass through if already H:mm / HH:mm. */
export function toTimeInputValue(value: string | Date | null | undefined): string {
  if (!value) return '';
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return '';
    const hh = String(value.getHours()).padStart(2, '0');
    const mm = String(value.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  }
  const s = String(value).trim();
  if (!s) return '';
  const timeMatch = /^(\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/.exec(s);
  if (timeMatch) {
    const hours = Number(timeMatch[1]);
    const minutes = Number(timeMatch[2]);
    const seconds = timeMatch[3] !== undefined ? Number(timeMatch[3]) : 0;
    if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59 || seconds < 0 || seconds > 59) {
      return '';
    }
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
  }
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
