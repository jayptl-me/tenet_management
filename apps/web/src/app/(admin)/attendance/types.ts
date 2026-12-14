export interface AttendanceLocationProof {
  distanceMeters?: number;
  accuracyMeters?: number;
  insideGeofence?: boolean;
  isMocked?: boolean;
  capturedAt?: string;
}

export interface AttendanceDetail {
  _id: string;
  tenant?: {
    _id?: string;
    user?: { _id?: string; name?: string; email?: string; phone?: string } | null;
    room?: { _id?: string; roomNumber?: string } | null;
  } | null;
  tenantId?: {
    _id?: string;
    userId?: { name?: string };
    roomId?: { roomNumber?: string };
    bedId?: string;
  };
  date: string;
  status: string;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  checkIn?: string | null;
  checkOut?: string | null;
  method?: string;
  bedId?: string;
  recordedBy?: { _id?: string; name?: string } | null;
  verificationStatus?: 'not_required' | 'pending_review' | 'verified' | 'rejected';
  verificationNotes?: string;
  verifiedBy?: { _id?: string; name?: string } | null;
  verifiedAt?: string | null;
  locationProof?: AttendanceLocationProof;
  checkOutLocationProof?: AttendanceLocationProof;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface AttendanceRow {
  _id: string;
  tenant?: {
    _id?: string;
    user?: { name?: string } | null;
    room?: { roomNumber?: string } | null;
  } | null;
  tenantId?: unknown;
  date: string;
  status: string;
  method?: string;
  checkIn?: string | null;
  checkOut?: string | null;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  notes?: string;
  recordedBy?: { _id?: string; name?: string } | null;
  verificationStatus?: 'not_required' | 'pending_review' | 'verified' | 'rejected';
  verificationNotes?: string;
  locationProof?: AttendanceLocationProof;
  checkOutLocationProof?: AttendanceLocationProof;
  createdAt: string;
}
