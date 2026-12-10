import { z } from 'zod';

export const amenityCountSchema = z.strictObject({
  amenityKey: z
    .string()
    .min(1)
    .regex(/^[a-z][a-z0-9_]*$/, 'Must be a valid amenity key'),
  count: z.number().int().min(0).max(10),
});

export type AmenityCount = z.infer<typeof amenityCountSchema>;

export const createFloorSchema = z.strictObject({
  floorNumber: z.number().int().min(0, 'Floor number must be 0 or greater'),
  label: z.string().min(1, 'Label is required').max(50, 'Label too long'),
  totalRooms: z.number().int().min(1, 'Must have at least 1 room').max(50, 'Max 50 rooms'),
  amenityCounts: z.array(amenityCountSchema).optional(),
  amenities: z
    .object({
      washingMachines: z.number().int().min(0).max(5).optional(),
      fridges: z.number().int().min(0).max(5).optional(),
    })
    .optional(),
});

export const updateFloorSchema = createFloorSchema.partial();

export type IFloorUpdate = z.infer<typeof updateFloorSchema>;

export const floorServiceSummarySchema = z.object({
  operational: z.number(),
  degraded: z.number(),
  down: z.number(),
  openComplaints: z.number(),
});

export type FloorServiceSummary = z.infer<typeof floorServiceSummarySchema>;

export const floorOverviewStatsSchema = z.object({
  activeRooms: z.number(),
  totalBeds: z.number(),
  occupiedBeds: z.number(),
  vacantBeds: z.number(),
  occupancyPct: z.number(),
  potentialRent: z.number(),
  services: floorServiceSummarySchema,
});

export type FloorOverviewStats = z.infer<typeof floorOverviewStatsSchema>;

export const floorOverviewBedSchema = z.object({
  bedId: z.string(),
  isOccupied: z.boolean(),
});

export type FloorOverviewBed = z.infer<typeof floorOverviewBedSchema>;

export const floorOverviewRowSchema = z.object({
  _id: z.string(),
  id: z.string().optional(),
  label: z.string(),
  floorNumber: z.number(),
  totalRooms: z.number(),
  stats: floorOverviewStatsSchema,
  beds: z.array(floorOverviewBedSchema),
});

export type FloorOverviewRow = z.infer<typeof floorOverviewRowSchema>;

export const floorDetailSchema = z.object({
  _id: z.string(),
  id: z.string().optional(),
  label: z.string(),
  floorNumber: z.number(),
  totalRooms: z.number(),
  amenityCounts: z
    .array(
      z.object({
        amenityKey: z.string(),
        count: z.number(),
      }),
    )
    .optional(),
  createdAt: z.string().optional(),
});

export type FloorDetail = z.infer<typeof floorDetailSchema>;

export const floorDetailStatsSchema = z.object({
  activeRooms: z.number(),
  inactiveRooms: z.number(),
  totalBeds: z.number(),
  occupiedBeds: z.number(),
  vacantBeds: z.number(),
  occupancyPct: z.number(),
  potentialRent: z.number(),
});

export type FloorDetailStats = z.infer<typeof floorDetailStatsSchema>;

export const floorRoomListingBedSchema = z.object({
  bedId: z.string(),
  isOccupied: z.boolean(),
  tenantId: z.string().nullable().optional(),
  tenantName: z.string().nullable().optional(),
});

export type FloorRoomListingBed = z.infer<typeof floorRoomListingBedSchema>;

export const floorRoomListingSchema = z.object({
  _id: z.string(),
  id: z.string().optional(),
  roomNumber: z.string(),
  sharingType: z.number(),
  monthlyRent: z.number(),
  isActive: z.boolean(),
  beds: z.array(floorRoomListingBedSchema).optional(),
});

export type FloorRoomListing = z.infer<typeof floorRoomListingSchema>;

export const floorRoomsResponseSchema = z.object({
  floor: floorDetailSchema.optional(),
  rooms: z.array(floorRoomListingSchema),
  stats: floorDetailStatsSchema,
});

export type FloorRoomsResponse = z.infer<typeof floorRoomsResponseSchema>;

export interface IFloor {
  id: string;
  floorNumber: number;
  label: string;
  totalRooms: number;
  amenityCounts: AmenityCount[];
  /** @deprecated Use amenityCounts instead */
  amenities?: {
    washingMachines: number;
    fridges: number;
  };
  createdAt: string;
}

export interface IFloorCreate {
  floorNumber: number;
  label: string;
  totalRooms: number;
  amenityCounts?: AmenityCount[];
}
