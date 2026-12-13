import { afterEach, describe, expect, it, mock } from 'bun:test';
import { resetRegionalStoreForTests, setActiveRegionalProfile } from './regional';
import { generateWhatsAppUrl, shareViaWhatsApp } from './whatsapp';

const originalWindow = globalThis.window;
const originalNavigator = globalThis.navigator;

afterEach(() => {
  resetRegionalStoreForTests();
  Object.defineProperty(globalThis, 'window', {
    value: originalWindow,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'navigator', {
    value: originalNavigator,
    configurable: true,
    writable: true,
  });
});

describe('generateWhatsAppUrl', () => {
  it('normalizes 10-digit and 0-prefixed Indian local numbers with +91', () => {
    expect(generateWhatsAppUrl('9876543210', 'Hello!')).toBe(
      'https://wa.me/919876543210?text=Hello!',
    );
    expect(generateWhatsAppUrl('09876543210', 'Rent due')).toBe(
      'https://wa.me/919876543210?text=Rent%20due',
    );
  });

  it('preserves already internationalized numbers and strips formatting', () => {
    expect(generateWhatsAppUrl('+91 98765-43210', 'Hi')).toBe('https://wa.me/919876543210?text=Hi');
    expect(generateWhatsAppUrl('+1 (415) 555-0199', 'Hi')).toBe(
      'https://wa.me/14155550199?text=Hi',
    );
  });

  it('uses the active regional calling code for non-IN profiles', () => {
    setActiveRegionalProfile({
      countryCode: 'US',
      callingCode: '+1',
      currency: 'USD',
      locale: 'en-US',
      timezone: 'America/New_York',
      phoneFormatMode: 'country',
    });
    expect(generateWhatsAppUrl('4155550199', 'Update')).toBe(
      'https://wa.me/14155550199?text=Update',
    );
  });

  it('keeps empty phone strings valid for broadcast sharing', () => {
    expect(generateWhatsAppUrl('', 'Announcement text')).toBe(
      'https://wa.me/?text=Announcement%20text',
    );
  });
});

describe('shareViaWhatsApp', () => {
  it('opens WhatsApp without copying when window.open succeeds', async () => {
    const openMock = mock(() => ({ closed: false }) as unknown as Window);
    const writeTextMock = mock(async () => undefined);

    Object.defineProperty(globalThis, 'window', {
      value: { open: openMock },
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'navigator', {
      value: { clipboard: { writeText: writeTextMock } },
      configurable: true,
      writable: true,
    });

    await shareViaWhatsApp('9876543210', 'Hello tenant');

    expect(openMock).toHaveBeenCalledTimes(1);
    expect(openMock).toHaveBeenCalledWith(
      'https://wa.me/919876543210?text=Hello%20tenant',
      '_blank',
      'noopener,noreferrer',
    );
    expect(writeTextMock).not.toHaveBeenCalled();
  });

  it('falls back to clipboard when window.open returns null (popup blocked)', async () => {
    const openMock = mock(() => null);
    const writeTextMock = mock(async () => undefined);

    Object.defineProperty(globalThis, 'window', {
      value: { open: openMock },
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'navigator', {
      value: { clipboard: { writeText: writeTextMock } },
      configurable: true,
      writable: true,
    });

    await shareViaWhatsApp('9876543210', 'Blocked popup text');

    expect(openMock).toHaveBeenCalledTimes(1);
    expect(writeTextMock).toHaveBeenCalledTimes(1);
    expect(writeTextMock).toHaveBeenCalledWith('Blocked popup text');
  });

  it('falls back to clipboard when window.open throws', async () => {
    const openMock = mock(() => {
      throw new Error('Blocked');
    });
    const writeTextMock = mock(async () => undefined);

    Object.defineProperty(globalThis, 'window', {
      value: { open: openMock },
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'navigator', {
      value: { clipboard: { writeText: writeTextMock } },
      configurable: true,
      writable: true,
    });

    await shareViaWhatsApp('9876543210', 'Thrown error text');

    expect(writeTextMock).toHaveBeenCalledTimes(1);
    expect(writeTextMock).toHaveBeenCalledWith('Thrown error text');
  });
});
