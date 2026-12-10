import { describe, expect, it } from 'bun:test';
import { isSafeGoogleMapsEmbedUrl, isSafePublicHttpsUrl } from './url-validation';

describe('web url-validation', () => {
  it('accepts valid Google Maps embed URLs and rejects unsafe ones', () => {
    expect(isSafeGoogleMapsEmbedUrl('https://www.google.com/maps/embed?pb=!1m18')).toBe(true);
    expect(isSafeGoogleMapsEmbedUrl('https://www.google.com/maps/embed/v1/place?q=test')).toBe(
      true,
    );

    expect(isSafeGoogleMapsEmbedUrl('')).toBe(false);
    expect(isSafeGoogleMapsEmbedUrl(undefined)).toBe(false);
    expect(isSafeGoogleMapsEmbedUrl('http://www.google.com/maps/embed?pb=123')).toBe(false);
    expect(isSafeGoogleMapsEmbedUrl('https://evil.com/maps/embed?pb=123')).toBe(false);
    expect(isSafeGoogleMapsEmbedUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeGoogleMapsEmbedUrl('https://127.0.0.1/maps/embed')).toBe(false);
  });

  it('accepts public HTTPS social links and rejects unsafe schemes or internal hosts', () => {
    expect(isSafePublicHttpsUrl('https://instagram.com/tenetpg')).toBe(true);
    expect(isSafePublicHttpsUrl('https://wa.me/919876543210')).toBe(true);

    expect(isSafePublicHttpsUrl('')).toBe(false);
    expect(isSafePublicHttpsUrl(undefined)).toBe(false);
    expect(isSafePublicHttpsUrl('http://instagram.com/tenetpg')).toBe(false);
    expect(isSafePublicHttpsUrl('javascript:alert(1)')).toBe(false);
    expect(isSafePublicHttpsUrl('file:///etc/passwd')).toBe(false);
    expect(isSafePublicHttpsUrl('https://localhost/admin')).toBe(false);
    expect(isSafePublicHttpsUrl('https://169.254.169.254/latest/meta-data/')).toBe(false);
  });
});
