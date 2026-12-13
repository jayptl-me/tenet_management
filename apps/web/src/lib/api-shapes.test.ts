import { describe, expect, it } from 'bun:test';
import {
  invoiceIdOf,
  tenantBedId,
  tenantDisplayName,
  tenantFloorLabel,
  tenantIdOf,
  tenantRoomNumber,
  toTimeInputValue,
} from './api-shapes';

describe('tenant and invoice adapters', () => {
  it('resolves display name, room number, bed ID, and IDs across populated and raw shapes', () => {
    expect(tenantDisplayName({ userId: { name: 'Asha' } })).toBe('Asha');
    expect(tenantDisplayName({ user: { name: 'Vikram' } })).toBe('Vikram');
    expect(tenantDisplayName('raw-id')).toBe('N/A');
    expect(tenantDisplayName(null)).toBe('N/A');

    expect(tenantRoomNumber({ roomId: { roomNumber: '101' } })).toBe('101');
    expect(tenantRoomNumber({ room: { roomNumber: '202' } })).toBe('202');
    expect(tenantRoomNumber(undefined)).toBe('N/A');

    expect(tenantBedId({ bedId: 'B1' })).toBe('B1');
    expect(tenantBedId({ bedId: null })).toBe('');
    expect(tenantBedId('raw-id')).toBe('');

    expect(tenantIdOf('ten-raw')).toBe('ten-raw');
    expect(tenantIdOf({ _id: 'ten-mongo' })).toBe('ten-mongo');
    expect(tenantIdOf({ id: 'ten-virtual' })).toBe('ten-virtual');
    expect(tenantIdOf(null)).toBe('');

    expect(invoiceIdOf('inv-raw')).toBe('inv-raw');
    expect(invoiceIdOf({ _id: 'inv-mongo' })).toBe('inv-mongo');
    expect(invoiceIdOf({ id: 'inv-virtual' })).toBe('inv-virtual');
    expect(invoiceIdOf(undefined)).toBe('');
  });
});

describe('tenantFloorLabel', () => {
  it('resolves floor from roomId.floor, roomId.floorId, room.floor, and room.floorId', () => {
    expect(tenantFloorLabel({ roomId: { floor: { label: 'Ground Floor' } } })).toBe('Ground Floor');
    expect(tenantFloorLabel({ roomId: { floorId: { floorNumber: 2 } } })).toBe('Floor 2');
    expect(tenantFloorLabel({ room: { floor: { label: 'Mezzanine' } } })).toBe('Mezzanine');
    expect(tenantFloorLabel({ room: { floorId: { label: 'Third Floor' } } })).toBe('Third Floor');
    expect(tenantFloorLabel({ room: { floorId: { floorNumber: 0 } } })).toBe('Floor 0');
  });

  it('ignores string-only floorId values and returns empty string when missing', () => {
    expect(tenantFloorLabel({ roomId: { floorId: '507f1f77bcf86cd799439011' } })).toBe('');
    expect(tenantFloorLabel({ room: { floorId: '507f1f77bcf86cd799439011' } })).toBe('');
    expect(tenantFloorLabel('raw-id')).toBe('');
    expect(tenantFloorLabel(null)).toBe('');
  });
});

describe('toTimeInputValue', () => {
  it('accepts HH:mm, HH:mm:ss, and single-digit H:mm / H:mm:ss values with zero-padding', () => {
    expect(toTimeInputValue('09:30')).toBe('09:30');
    expect(toTimeInputValue('09:30:45')).toBe('09:30');
    expect(toTimeInputValue('9:30')).toBe('09:30');
    expect(toTimeInputValue('9:05:12')).toBe('09:05');
    expect(toTimeInputValue('0:00')).toBe('00:00');
    expect(toTimeInputValue('23:59')).toBe('23:59');
  });

  it('rejects out-of-range time strings by returning empty string', () => {
    expect(toTimeInputValue('25:99')).toBe('');
    expect(toTimeInputValue('24:00')).toBe('');
    expect(toTimeInputValue('12:60')).toBe('');
    expect(toTimeInputValue('12:30:60')).toBe('');
  });

  it('formats Date instances and ISO datetime strings into HH:mm', () => {
    const localDate = new Date(2026, 2, 15, 8, 7, 0);
    expect(toTimeInputValue(localDate)).toBe('08:07');
    expect(toTimeInputValue('2026-03-15T08:07:00')).toBe('08:07');
  });

  it('returns empty string for null, undefined, empty, or unparseable input', () => {
    expect(toTimeInputValue(null)).toBe('');
    expect(toTimeInputValue(undefined)).toBe('');
    expect(toTimeInputValue('')).toBe('');
    expect(toTimeInputValue('not-a-time')).toBe('');
  });
});
