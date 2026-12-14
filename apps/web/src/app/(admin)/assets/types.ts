export interface PopulatedRef {
  _id?: string;
  label?: string;
  floorNumber?: number;
  roomNumber?: string;
}

export interface AssetDetail {
  _id: string;
  name: string;
  category: string;
  location?: string;
  floorId?: PopulatedRef | string | null;
  roomId?: PopulatedRef | string | null;
  quantity?: number;
  lowStockThreshold?: number;
  status: string;
  purchasedDate?: string | null;
  lastServicedDate?: string | null;
  nextServiceDate?: string | null;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AssetRow {
  _id: string;
  name: string;
  category: string;
  location?: string;
  floorId?: PopulatedRef | string | null;
  roomId?: PopulatedRef | string | null;
  quantity?: number;
  lowStockThreshold?: number;
  nextServiceDate?: string | null;
  status: string;
  notes?: string;
  createdAt?: string;
}
