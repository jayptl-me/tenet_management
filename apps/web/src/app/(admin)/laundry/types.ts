export interface LaundryTenant {
  _id: string;
  bedId?: string | null;
  user?: { name?: string; phone?: string };
  room?: { roomNumber?: string; floor?: { label?: string } | null };
}
