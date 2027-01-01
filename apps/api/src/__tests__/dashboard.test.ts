import { describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import mongoose from 'mongoose';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import { User } from '../models/user.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { Complaint } from '../models/complaint.js';
import { ServiceStatus } from '../models/serviceStatus.js';
import { Enquiry } from '../models/enquiry.js';
import { Notification } from '../models/notification.js';
import { addMonthsToMonthKey, monthKeysEndingInTZ } from '../lib/dates.js';
import dashboardRoutes from '../routes/dashboard.js';

type Json = Record<string, unknown>;
type AnyDoc = Record<string, unknown>;

const createUser = User.create.bind(User) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;

const app = new Hono();
app.onError(globalErrorHandler);
const api = new Hono().basePath('/api/v1');
api.route('/dashboard', dashboardRoutes);
app.route('/', api);

async function req(path: string, token?: string) {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await app.request(path, { method: 'GET', headers });
  return { status: res.status, json: (await res.json()) as Json };
}

let seq = 0;
async function createAuthUser(role: 'admin' | 'tenant') {
  seq += 1;
  const doc = await createUser({
    name: `Dashboard ${role} ${seq}`,
    email: `dashboard-${role}-${seq}@example.com`,
    phone: `+9100${'10'}${String(String(10000000 + seq).slice(-8))
      .slice(-6)
      .padStart(6, '0')}`,
    passwordHash: 'dummyhash',
    role,
    isActive: true,
  });
  return {
    id: String(doc._id),
    token: await signAccessToken({ sub: String(doc._id), role }),
  };
}

function dateInMonth(monthKey: string, day: number): Date {
  const [yearRaw, monthRaw] = monthKey.split('-').map(Number);
  return new Date(yearRaw ?? 1970, (monthRaw ?? 1) - 1, day, 12, 0, 0, 0);
}

describe('Dashboard routes', () => {
  describe('GET /api/v1/dashboard/stats', () => {
    it('populates Floor.label in serviceHistory and falls back to Unknown floor only when floor is missing', async () => {
      const admin = await createAuthUser('admin');
      const floor1 = await Floor.create({ floorNumber: 1, label: 'Floor 1', totalRooms: 2 });
      const now = new Date();
      const missingFloorId = new mongoose.Types.ObjectId();

      const activeWifi = await ServiceStatus.create({
        floorId: floor1._id,
        serviceType: 'wifi',
        status: 'degraded',
        lastUpdatedBy: new mongoose.Types.ObjectId(admin.id),
        lastUpdatedAt: now,
      });
      const missingFloorService = await ServiceStatus.create({
        floorId: missingFloorId,
        serviceType: 'water',
        status: 'down',
        lastUpdatedBy: new mongoose.Types.ObjectId(admin.id),
        lastUpdatedAt: new Date(now.getTime() - 60_000),
      });
      const archivedWifi = await ServiceStatus.create({
        floorId: floor1._id,
        serviceType: 'wifi',
        status: 'operational',
        lastUpdatedBy: new mongoose.Types.ObjectId(admin.id),
        lastUpdatedAt: now,
        archivedAt: new Date(),
      });

      const res = await req('/api/v1/dashboard/stats', admin.token);
      expect(res.status).toBe(200);
      expect(res.json.success).toBe(true);

      const data = res.json.data as {
        serviceHistory: Array<{
          id: string;
          title: string;
          description: string;
          status: string;
        }>;
      };

      expect(data.serviceHistory).toHaveLength(2);
      const wifiHistory = data.serviceHistory.find((entry) => entry.id === String(activeWifi._id));
      const missingFloorHistory = data.serviceHistory.find(
        (entry) => entry.id === String(missingFloorService._id),
      );
      const archivedHistory = data.serviceHistory.find(
        (entry) => entry.id === String(archivedWifi._id),
      );

      expect(wifiHistory).toMatchObject({
        id: String(activeWifi._id),
        title: 'wifi — degraded',
        description: 'Floor 1: Service status changed to degraded',
        status: 'warning',
      });
      expect(missingFloorHistory).toMatchObject({
        id: String(missingFloorService._id),
        title: 'water — down',
        description: 'Unknown floor: Service status changed to down',
        status: 'danger',
      });
      expect(archivedHistory).toBeUndefined();
    });

    it('excludes archived complaints from complaintsByCategory', async () => {
      const admin = await createAuthUser('admin');
      const resident = await createAuthUser('tenant');
      const floor1 = await Floor.create({ floorNumber: 1, label: 'Floor 1', totalRooms: 2 });
      const room = await Room.create({
        roomNumber: 'D-101',
        floorId: floor1._id,
        sharingType: 2,
        monthlyRent: 8000,
        beds: Room.generateBeds(2),
        isActive: true,
      });
      const tenant = await Tenant.create({
        userId: new mongoose.Types.ObjectId(resident.id),
        roomId: room._id,
        bedId: 'A',
        moveInDate: new Date(),
        monthlyRent: 8000,
        isActive: true,
      });

      await Complaint.create([
        {
          tenantId: tenant._id,
          roomId: room._id,
          category: 'wifi',
          title: 'Slow wifi in room 101',
          description: 'Connection drops frequently in the evening.',
          status: 'open',
        },
        {
          tenantId: tenant._id,
          roomId: room._id,
          category: 'wifi',
          title: 'Router disconnects on Floor 1',
          description: 'Wi-Fi router needs reboot.',
          status: 'in_progress',
        },
        {
          tenantId: tenant._id,
          roomId: room._id,
          category: 'water',
          title: 'Low water pressure',
          description: 'Morning tap pressure is low.',
          status: 'resolved',
        },
        {
          tenantId: tenant._id,
          roomId: room._id,
          category: 'wifi',
          title: 'Archived wifi ticket 1',
          description: 'Old archived ticket.',
          status: 'open',
          archivedAt: new Date(),
        },
        {
          tenantId: tenant._id,
          roomId: room._id,
          category: 'noise',
          title: 'Archived noise ticket',
          description: 'Old archived noise ticket.',
          status: 'open',
          archivedAt: new Date(),
        },
      ]);

      const res = await req('/api/v1/dashboard/stats', admin.token);
      expect(res.status).toBe(200);
      expect(res.json.success).toBe(true);

      const data = res.json.data as {
        complaints: { open: number; inProgress: number; resolved: number; dismissed: number };
        complaintsByCategory: Array<{ _id: string; count: number }>;
      };

      expect(data.complaints).toEqual({ open: 1, inProgress: 1, resolved: 1, dismissed: 0 });
      expect(data.complaintsByCategory).toEqual([
        { _id: 'wifi', count: 2 },
        { _id: 'water', count: 1 },
      ]);
    });

    it('excludes archived ServiceStatus records from amenityHealth', async () => {
      const admin = await createAuthUser('admin');
      const floor1 = await Floor.create({ floorNumber: 1, label: 'Floor 1', totalRooms: 2 });
      const now = new Date();

      await ServiceStatus.create([
        {
          floorId: floor1._id,
          serviceType: 'wifi',
          status: 'degraded',
          lastUpdatedBy: new mongoose.Types.ObjectId(admin.id),
          lastUpdatedAt: now,
        },
        {
          floorId: floor1._id,
          serviceType: 'water',
          status: 'down',
          lastUpdatedBy: new mongoose.Types.ObjectId(admin.id),
          lastUpdatedAt: now,
        },
        {
          floorId: floor1._id,
          serviceType: 'wifi',
          status: 'operational',
          lastUpdatedBy: new mongoose.Types.ObjectId(admin.id),
          lastUpdatedAt: now,
          archivedAt: new Date(),
        },
        {
          floorId: floor1._id,
          serviceType: 'geyser',
          status: 'down',
          lastUpdatedBy: new mongoose.Types.ObjectId(admin.id),
          lastUpdatedAt: now,
          archivedAt: new Date(),
        },
      ]);

      const res = await req('/api/v1/dashboard/stats', admin.token);
      expect(res.status).toBe(200);
      expect(res.json.success).toBe(true);

      const data = res.json.data as {
        services: { operational: number; degraded: number; down: number };
        amenityHealth: Record<
          string,
          { operational: number; degraded: number; down: number; total: number }
        >;
      };

      expect(data.services).toEqual({ operational: 0, degraded: 1, down: 1 });
      expect(data.amenityHealth).toEqual({
        wifi: { operational: 0, degraded: 1, down: 0, total: 1 },
        water: { operational: 0, degraded: 0, down: 1, total: 1 },
      });
    });

    it('enforces admin-only auth guard', async () => {
      const resident = await createAuthUser('tenant');

      const unauth = await req('/api/v1/dashboard/stats');
      expect(unauth.status).toBe(401);

      const forbidden = await req('/api/v1/dashboard/stats', resident.token);
      expect(forbidden.status).toBe(403);
    });
  });

  describe('GET /api/v1/dashboard/badges', () => {
    it('returns active unread notifications, open complaints, and new enquiries while excluding archived records', async () => {
      const admin = await createAuthUser('admin');
      const resident = await createAuthUser('tenant');
      const floor = await Floor.create({ floorNumber: 2, label: 'Floor 2', totalRooms: 1 });
      const room = await Room.create({
        roomNumber: 'D-201',
        floorId: floor._id,
        sharingType: 2,
        monthlyRent: 7500,
        beds: Room.generateBeds(2),
        isActive: true,
      });
      const tenant = await Tenant.create({
        userId: new mongoose.Types.ObjectId(resident.id),
        roomId: room._id,
        bedId: 'A',
        moveInDate: new Date(),
        monthlyRent: 7500,
        isActive: true,
      });

      const residentOid = new mongoose.Types.ObjectId(resident.id);

      // Notifications: 2 active unread, 1 read, 1 archived unread
      await Notification.create([
        {
          targetType: 'individual',
          targetIds: [resident.id],
          title: 'Active unread 1',
          body: 'Please review your notice.',
          type: 'announcement',
          recipientUserIds: [residentOid],
          unreadBy: [residentOid],
        },
        {
          targetType: 'individual',
          targetIds: [resident.id],
          title: 'Active unread 2',
          body: 'Rent invoice generated.',
          type: 'announcement',
          recipientUserIds: [residentOid],
          unreadBy: [residentOid],
        },
        {
          targetType: 'individual',
          targetIds: [resident.id],
          title: 'Already read',
          body: 'This notification has been read.',
          type: 'announcement',
          recipientUserIds: [residentOid],
          unreadBy: [],
        },
        {
          targetType: 'individual',
          targetIds: [resident.id],
          title: 'Archived unread',
          body: 'Archived notification should not count.',
          type: 'announcement',
          recipientUserIds: [residentOid],
          unreadBy: [residentOid],
          isArchived: true,
          archivedAt: new Date(),
        },
      ]);

      // Complaints: 1 active open, 1 active resolved, 1 archived open
      await Complaint.create([
        {
          tenantId: tenant._id,
          roomId: room._id,
          category: 'lights',
          title: 'Tube light flickering',
          description: 'Light flickers in hallway.',
          status: 'open',
        },
        {
          tenantId: tenant._id,
          roomId: room._id,
          category: 'lights',
          title: 'Bulb replaced',
          description: 'Already resolved.',
          status: 'resolved',
        },
        {
          tenantId: tenant._id,
          roomId: room._id,
          category: 'lights',
          title: 'Archived open complaint',
          description: 'Should not count in badges.',
          status: 'open',
          archivedAt: new Date(),
        },
      ]);

      // Enquiries: 2 active new, 1 active contacted, 1 archived new
      await Enquiry.create([
        {
          name: 'Lead One',
          phone: '+910000000001',
          preferredSharing: '2',
          status: 'new',
        },
        {
          name: 'Lead Two',
          phone: '+910000000003',
          preferredSharing: '3',
          status: 'new',
        },
        {
          name: 'Lead Contacted',
          phone: '+910000000004',
          preferredSharing: '2',
          status: 'contacted',
        },
        {
          name: 'Lead Archived',
          phone: '+910000000005',
          preferredSharing: '2',
          status: 'new',
          archivedAt: new Date(),
        },
      ]);

      const res = await req('/api/v1/dashboard/badges', admin.token);
      expect(res.status).toBe(200);
      expect(res.json).toEqual({
        success: true,
        data: {
          unreadNotifications: 2,
          openComplaints: 1,
          pendingEnquiries: 2,
        },
      });
    });

    it('enforces admin-only auth guard', async () => {
      const resident = await createAuthUser('tenant');

      const unauth = await req('/api/v1/dashboard/badges');
      expect(unauth.status).toBe(401);

      const forbidden = await req('/api/v1/dashboard/badges', resident.token);
      expect(forbidden.status).toBe(403);
    });
  });

  describe('GET /api/v1/dashboard/occupancy-history', () => {
    it('returns 6-month occupancy history using active rooms, non-archived tenants, and checkout boundaries', async () => {
      const admin = await createAuthUser('admin');
      const months = monthKeysEndingInTZ(6);
      const floor = await Floor.create({ floorNumber: 3, label: 'Floor 3', totalRooms: 3 });

      // Active rooms: 2 + 3 = 5 total beds; inactive room (4 beds) must be excluded
      const room1 = await Room.create({
        roomNumber: 'D-301',
        floorId: floor._id,
        sharingType: 2,
        monthlyRent: 8000,
        beds: Room.generateBeds(2),
        isActive: true,
      });
      const room2 = await Room.create({
        roomNumber: 'D-302',
        floorId: floor._id,
        sharingType: 3,
        monthlyRent: 7000,
        beds: Room.generateBeds(3),
        isActive: true,
      });
      await Room.create({
        roomNumber: 'D-303',
        floorId: floor._id,
        sharingType: 4,
        monthlyRent: 6000,
        beds: Room.generateBeds(4),
        isActive: false,
      });

      const u1 = await createAuthUser('tenant');
      const u2 = await createAuthUser('tenant');
      const u3 = await createAuthUser('tenant');
      const u4 = await createAuthUser('tenant');

      const beforeWindow = addMonthsToMonthKey(months[0]!, -2);

      await Tenant.create([
        // 1. Ongoing active tenant since before the 6-month window -> counted in all 6 months
        {
          userId: new mongoose.Types.ObjectId(u1.id),
          roomId: room1._id,
          bedId: 'A',
          moveInDate: dateInMonth(beforeWindow, 15),
          moveOutDate: null,
          monthlyRent: 8000,
          isActive: true,
        },
        // 2. Non-archived tenant who moved in during month[1] and checked out on the 1st of month[3]
        //    -> counted in month[1], month[2], month[3]; stops contributing in month[4] and month[5]
        {
          userId: new mongoose.Types.ObjectId(u2.id),
          roomId: room1._id,
          bedId: 'B',
          moveInDate: dateInMonth(months[1]!, 10),
          moveOutDate: dateInMonth(months[3]!, 1),
          monthlyRent: 8000,
          isActive: false,
        },
        // 3. Archived tenant -> excluded from all months
        {
          userId: new mongoose.Types.ObjectId(u3.id),
          roomId: room2._id,
          bedId: 'A',
          moveInDate: dateInMonth(beforeWindow, 1),
          moveOutDate: null,
          monthlyRent: 7000,
          isActive: false,
          archivedAt: new Date(),
        },
        // 4. Active tenant who moved in during the current month (month[5]) -> counted only in month[5]
        {
          userId: new mongoose.Types.ObjectId(u4.id),
          roomId: room2._id,
          bedId: 'B',
          moveInDate: dateInMonth(months[5]!, 1),
          moveOutDate: null,
          monthlyRent: 7000,
          isActive: true,
        },
      ]);

      const res = await req('/api/v1/dashboard/occupancy-history', admin.token);
      expect(res.status).toBe(200);
      expect(res.json).toEqual({
        success: true,
        data: [
          { month: months[0], occupied: 1, total: 5 },
          { month: months[1], occupied: 2, total: 5 },
          { month: months[2], occupied: 2, total: 5 },
          { month: months[3], occupied: 2, total: 5 },
          { month: months[4], occupied: 1, total: 5 },
          { month: months[5], occupied: 2, total: 5 },
        ],
      });
    });

    it('enforces admin-only auth guard', async () => {
      const resident = await createAuthUser('tenant');

      const unauth = await req('/api/v1/dashboard/occupancy-history');
      expect(unauth.status).toBe(401);

      const forbidden = await req('/api/v1/dashboard/occupancy-history', resident.token);
      expect(forbidden.status).toBe(403);
    });
  });
});
