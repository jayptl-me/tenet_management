export interface FloorRecord {
  _id: string;
  label: string;
  floorNumber: number;
  totalRooms: number;
  amenityCounts?: Array<{ amenityKey: string; count: number }>;
  createdAt?: string;
}

export interface ExistingFloor {
  id: string;
  _id?: string;
  floorNumber: number;
  label: string;
  totalRooms: number;
}

export interface FloorFormValues {
  label: string;
  floorNumber: number;
  [key: string]: number | string | undefined;
}

export interface CreateFloorFormValues extends FloorFormValues {
  totalRooms: number;
}
