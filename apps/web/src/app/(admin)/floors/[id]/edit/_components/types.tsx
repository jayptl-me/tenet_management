'use client';

import type { ReactNode } from 'react';
import { LayoutGrid, Shirt, Refrigerator } from 'lucide-react';

export type PerFloorAmenity = {
  key: string;
  label: string;
  maxPerFloor?: number;
  icon?: string;
};

export interface ExistingFloor {
  id: string;
  floorNumber: number;
  label: string;
  totalRooms: number;
}

export interface FloorDetail {
  _id: string;
  label: string;
  floorNumber: number;
  totalRooms: number;
  amenityCounts?: Array<{ amenityKey: string; count: number }>;
  createdAt?: string;
}

export interface FloorStats {
  activeRooms: number;
  inactiveRooms: number;
  totalBeds: number;
  occupiedBeds: number;
  vacantBeds: number;
  occupancyPct: number;
  potentialRent: number;
}

export interface RoomListing {
  _id: string;
  roomNumber: string;
  sharingType: number;
  monthlyRent: number;
  isActive: boolean;
  beds?: Array<{ bedId: string; isOccupied: boolean; tenantName?: string }>;
}

export interface MachineListing {
  _id: string;
  machineNumber: number;
  label?: string;
  status: string;
}

export interface ComputedFloorStats extends Omit<FloorStats, 'activeRooms'> {
  activeRooms: RoomListing[];
  bedsCount: number;
  occupiedBedsDisplay: number;
}

export const FLOOR_PRESETS = [
  'Ground Floor',
  'First Floor',
  'Second Floor',
  'Third Floor',
  'Fourth Floor',
  'Basement',
  'Mezzanine',
  'Penthouse',
  'Terrace',
];

const FALLBACK_ICON_MAP: Record<string, ReactNode> = {
  washing_machine: <Shirt className="h-4 w-4" />,
  fridge: <Refrigerator className="h-4 w-4" />,
  washing_machines: <Shirt className="h-4 w-4" />,
  fridges: <Refrigerator className="h-4 w-4" />,
};

export function amenityIcon(key: string): ReactNode {
  return FALLBACK_ICON_MAP[key] ?? <LayoutGrid className="h-4 w-4" />;
}

export function formatCurrency(amount: number | null | undefined): string {
  if (amount == null) return '\u20B90';
  try {
    return `\u20B9${amount.toLocaleString('en-IN')}`;
  } catch {
    return `\u20B9${amount}`;
  }
}
