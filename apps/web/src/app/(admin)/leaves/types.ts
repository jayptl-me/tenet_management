export interface LeaveTenant {
  _id?: string;
  bedId?: string | null;
  user?: { _id?: string; name?: string; email?: string; phone?: string } | null;
  room?: { _id?: string; roomNumber?: string; floor?: { label?: string } | null } | null;
}

export interface LeaveDetail {
  _id: string;
  tenant?: LeaveTenant | null;
  fromDate?: string;
  toDate?: string;
  startDate?: string;
  endDate?: string;
  reason?: string;
  status?: string;
  adminNotes?: string;
  approvedByName?: string | null;
  approvedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface LeaveRow {
  _id: string;
  id?: string;
  tenant?: LeaveTenant | null;
  fromDate?: string;
  toDate?: string;
  /** The API also answers with fromDate/toDate aliased as startDate/endDate (leaves.ts:138-139). */
  startDate?: string;
  endDate?: string;
  reason?: string;
  status?: string;
  adminNotes?: string;
  approvedByName?: string | null;
  approvedAt?: string | null;
  createdAt?: string;
}
