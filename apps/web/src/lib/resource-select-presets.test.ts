import { afterEach, describe, expect, it } from 'bun:test';
import { formatCurrency } from './format';
import { resetRegionalStoreForTests } from './regional';
import {
  floorLabel,
  roomLabel,
  roomSublabel,
  tenantLabel,
  tenantSublabel,
} from './resource-select-presets';

afterEach(() => {
  resetRegionalStoreForTests();
});

describe('resource-select-presets', () => {
  it('formats tenantLabel and tenantSublabel', () => {
    expect(tenantLabel({ user: { name: 'Riya' }, room: { roomNumber: '104' } })).toBe(
      'Riya — Room 104',
    );
    expect(tenantLabel({ userId: { name: 'Kabir' }, roomId: { roomNumber: '205' } })).toBe(
      'Kabir — Room 205',
    );
    expect(tenantLabel({})).toBe('Unknown — Room ?');

    expect(tenantSublabel({ monthlyRent: 8500 })).toBe(`${formatCurrency(8500)}/mo`);
    expect(tenantSublabel({})).toBe('');
  });

  it('formats floorLabel and roomLabel', () => {
    expect(floorLabel({ label: 'Ground Floor', floorNumber: 0 })).toBe('Ground Floor');
    expect(floorLabel({ floorNumber: 2 })).toBe('Floor 2');
    expect(floorLabel({})).toBe('Floor');

    expect(roomLabel({ roomNumber: '301', sharingType: 2 })).toBe('301 (2-share)');
    expect(roomLabel({ roomNumber: '302' })).toBe('302');
    expect(roomLabel({})).toBe('?');
  });

  it('formats roomSublabel with floor, populated floorId, floorNumber fallbacks, and monthlyRent', () => {
    const rent = `${formatCurrency(9000)}/mo`;

    expect(roomSublabel({ floor: { label: 'First Floor' }, monthlyRent: 9000 })).toBe(
      `First Floor · ${rent}`,
    );
    expect(roomSublabel({ floor: { floorNumber: 1 }, monthlyRent: 9000 })).toBe(
      `Floor 1 · ${rent}`,
    );
    expect(roomSublabel({ floorId: { label: 'Second Floor' }, monthlyRent: 9000 })).toBe(
      `Second Floor · ${rent}`,
    );
    expect(roomSublabel({ floorId: { floorNumber: 0 } })).toBe('Floor 0');
    expect(roomSublabel({ floorNumber: 3, monthlyRent: 9000 })).toBe(`Floor 3 · ${rent}`);
  });

  it('ignores string-only floorId values in roomSublabel', () => {
    const rent = `${formatCurrency(7500)}/mo`;
    expect(roomSublabel({ floorId: '507f1f77bcf86cd799439011', monthlyRent: 7500 })).toBe(rent);
    expect(roomSublabel({ floorId: '507f1f77bcf86cd799439011' })).toBe('');
    expect(roomSublabel({})).toBe('');
  });
});
