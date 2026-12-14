export interface RoomBed {
  bedId: string;
  isOccupied: boolean;
  tenantId?: string | null;
  tenantName?: string | null;
}
