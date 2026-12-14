export interface MachineDetail {
  _id: string;
  machineNumber: number;
  label: string;
  status: string;
  floorId?: string;
  floorLabel?: string;
  floorNumber?: number;
  currentUserId?: string | null;
  currentUser?: { id?: string; name?: string; room?: string } | null;
  claimedAt?: string | null;
  timerDuration?: number;
  timerEndsAt?: string | null;
  lastUsedAt?: string | null;
  notes?: string;
  createdAt?: string;
}
