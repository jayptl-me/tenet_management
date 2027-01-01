import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import {
  AppConfig,
  Asset,
  AttendanceRecord,
  AuditLog,
  Complaint,
  Counter,
  DailyMenu,
  ElectricityBill,
  Enquiry,
  Floor,
  Guardian,
  Invoice,
  LaundrySlot,
  LeaveApplication,
  MealFeedback,
  NoticePost,
  Notification,
  Payment,
  Room,
  ServiceStatus,
  Tenant,
  User,
  Visitor,
  WashingMachine,
} from '../models/index.js';
import { standardToJson, standardToJsonTransform } from '../models/toJsonTransform.js';

const STANDARD_MODELS = [
  ['AppConfig', AppConfig],
  ['Asset', Asset],
  ['AttendanceRecord', AttendanceRecord],
  ['Complaint', Complaint],
  ['DailyMenu', DailyMenu],
  ['ElectricityBill', ElectricityBill],
  ['Enquiry', Enquiry],
  ['Floor', Floor],
  ['Guardian', Guardian],
  ['Invoice', Invoice],
  ['LaundrySlot', LaundrySlot],
  ['LeaveApplication', LeaveApplication],
  ['MealFeedback', MealFeedback],
  ['NoticePost', NoticePost],
  ['Notification', Notification],
  ['Payment', Payment],
  ['Room', Room],
  ['ServiceStatus', ServiceStatus],
  ['Tenant', Tenant],
  ['User', User],
  ['WashingMachine', WashingMachine],
] as const;

describe('model toJSON serialization', () => {
  describe('standardToJsonTransform helper', () => {
    it('normalizes _id to string id and deletes _id and __v', () => {
      const objectId = new Types.ObjectId();
      const input: Record<string, unknown> = {
        _id: objectId,
        __v: 3,
        name: 'Sample',
        nested: { keep: true },
      };

      const result = standardToJsonTransform({}, input);

      expect(result).toEqual({
        id: objectId.toString(),
        name: 'Sample',
        nested: { keep: true },
      });
      expect('_id' in result).toBe(false);
      expect('__v' in result).toBe(false);
    });

    it('defaults id to empty string when _id is missing', () => {
      const result = standardToJsonTransform({}, { __v: 0, label: 'NoId' });

      expect(result).toEqual({ id: '', label: 'NoId' });
      expect('_id' in result).toBe(false);
      expect('__v' in result).toBe(false);
    });
  });

  describe('21 standard models', () => {
    it.each(STANDARD_MODELS)(
      '%s uses shared standardToJson transform and preserves toObject.virtuals',
      (_name, ModelRef) => {
        const toJsonOpt = ModelRef.schema.get('toJSON') as
          { virtuals?: boolean; transform?: unknown } | undefined;
        const toObjectOpt = ModelRef.schema.get('toObject') as { virtuals?: boolean } | undefined;

        expect(toJsonOpt?.virtuals).toBe(true);
        expect(toJsonOpt?.transform).toBe(standardToJson.transform);
        expect(toObjectOpt?.virtuals).toBe(true);
      },
    );

    it('serializes standard documents with string id and without _id or __v', async () => {
      const floor = await Floor.create({
        floorNumber: 1,
        label: 'First Floor',
        totalRooms: 4,
      });
      const floorJson = floor.toJSON() as unknown as Record<string, unknown>;

      expect(floorJson.id).toBe(String(floor._id));
      expect('_id' in floorJson).toBe(false);
      expect('__v' in floorJson).toBe(false);
      expect(floorJson.label).toBe('First Floor');

      const config = await AppConfig.create({
        pgName: 'Test PG',
        address: {
          line1: '123 Main Rd',
          city: 'Bengaluru',
          state: 'Karnataka',
          pincode: '560001',
        },
        phone: '+910000000001',
        email: 'admin@example.com',
        roomPricing: {
          sharing2: 10000,
          sharing3: 8000,
          sharing4: 6500,
        },
      });
      const configJson = config.toJSON() as unknown as Record<string, unknown>;

      expect(configJson.id).toBe(String(config._id));
      expect('_id' in configJson).toBe(false);
      expect('__v' in configJson).toBe(false);
      expect(configJson.pgName).toBe('Test PG');
    });

    it('preserves embedded subdocument serialization on Room (beds and roomAmenities)', async () => {
      const floor = await Floor.create({
        floorNumber: 2,
        label: 'Second Floor',
        totalRooms: 2,
      });

      const room = await Room.create({
        roomNumber: '201',
        floorId: floor._id,
        sharingType: 2,
        monthlyRent: 8500,
        beds: [
          { bedId: 'A', isOccupied: false, tenantId: null },
          { bedId: 'B', isOccupied: false, tenantId: null },
        ],
        roomAmenities: [{ amenityKey: 'wifi', status: 'operational' }],
      });

      const roomJson = room.toJSON() as unknown as Record<string, unknown>;

      expect(roomJson.id).toBe(String(room._id));
      expect('_id' in roomJson).toBe(false);
      expect('__v' in roomJson).toBe(false);
      expect(roomJson.beds).toEqual([
        { bedId: 'A', isOccupied: false, tenantId: null },
        { bedId: 'B', isOccupied: false, tenantId: null },
      ]);
      expect(roomJson.roomAmenities).toEqual([{ amenityKey: 'wifi', status: 'operational' }]);
    });
  });

  describe('custom and special models', () => {
    it('AuditLog.toJSON() maps createdAt to timestamp and strips createdAt, _id, and __v', async () => {
      const userId = new Types.ObjectId();
      const log = await AuditLog.create({
        userId,
        action: 'create',
        resource: 'tenant',
        resourceId: 'tenant-123',
        details: { note: 'created' },
      });

      const json = log.toJSON() as unknown as Record<string, unknown>;

      expect(json.id).toBe(String(log._id));
      expect(json.timestamp).toBeInstanceOf(Date);
      expect('createdAt' in json).toBe(false);
      expect('_id' in json).toBe(false);
      expect('__v' in json).toBe(false);
      expect(
        (AuditLog.schema.get('toObject') as { virtuals?: boolean } | undefined)?.virtuals,
      ).toBe(true);
    });

    it('Visitor.toJSON() aliases visitorName/visitorPhone to name/phone and strips originals, _id, and __v', async () => {
      const tenantId = new Types.ObjectId();
      const visitor = await Visitor.create({
        tenantId,
        visitorName: 'Asha Rao',
        visitorPhone: '+910000000001',
        purpose: 'Family visit',
        expectedArrival: new Date('2026-12-12T10:00:00Z'),
      });

      const json = visitor.toJSON() as unknown as Record<string, unknown>;

      expect(json.id).toBe(String(visitor._id));
      expect(json.name).toBe('Asha Rao');
      expect(json.phone).toBe('+910000000001');
      expect('visitorName' in json).toBe(false);
      expect('visitorPhone' in json).toBe(false);
      expect('_id' in json).toBe(false);
      expect('__v' in json).toBe(false);
      expect((Visitor.schema.get('toObject') as { virtuals?: boolean } | undefined)?.virtuals).toBe(
        true,
      );
    });

    it('User.toPublicJSON() strips passwordHash, loginAttempts, lockedUntil, and ntfyTopic', async () => {
      const created = await User.create({
        name: 'Test Resident',
        email: 'resident@example.com',
        phone: '+910000000003',
        passwordHash: 'PlainSecret123!',
        role: 'tenant',
        loginAttempts: 2,
        lockedUntil: new Date('2026-12-12T12:00:00Z'),
      });

      const loaded = await User.findById(created._id).select(
        '+passwordHash +loginAttempts +lockedUntil +ntfyTopic',
      );
      expect(loaded).not.toBeNull();

      const publicJson = loaded!.toPublicJSON() as unknown as Record<string, unknown>;

      expect(publicJson.id).toBe(String(created._id));
      expect(publicJson.email).toBe('resident@example.com');
      expect('_id' in publicJson).toBe(false);
      expect('__v' in publicJson).toBe(false);
      expect('passwordHash' in publicJson).toBe(false);
      expect('loginAttempts' in publicJson).toBe(false);
      expect('lockedUntil' in publicJson).toBe(false);
      expect('ntfyTopic' in publicJson).toBe(false);
    });

    it('Counter keeps default serialization without standard toJSON transform', async () => {
      const counter = await Counter.create({
        _id: 'invoice-202612',
        seq: 7,
      });

      const json = counter.toJSON() as unknown as Record<string, unknown>;

      expect(json._id).toBe('invoice-202612');
      expect(json.seq).toBe(7);
      expect(Counter.schema.get('toJSON')).toBeUndefined();
    });
  });
});
