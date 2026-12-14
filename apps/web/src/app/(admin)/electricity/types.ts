export interface RoomEntry {
  roomId?:
    | string
    | {
        _id?: string;
        roomNumber?: string;
        sharingType?: number;
        floorId?: { label?: string; floorNumber?: number } | string | null;
      };
  previousReading: number;
  currentReading: number;
  unitsConsumed: number;
  ratePerUnit: number;
  amount: number;
}

export interface LinkedInvoice {
  _id: string;
  invoiceNumber: string;
  tenantId: string;
  tenantName: string;
  tenantPhone?: string;
  roomNumber: string;
  /** The share the office wrote on the invoice. */
  electricityAmount: number;
  totalAmount: number;
  status: string;
  dueDate?: string;
}
