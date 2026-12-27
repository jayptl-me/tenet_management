import { describe, expect, it } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { LandingPageContent } from './page';

describe('landing page shows only owner-entered facts', () => {
  it('shows no invented gallery, claims, prices, amenities or address for an empty config', () => {
    const html = renderToStaticMarkup(createElement(LandingPageContent, { initialConfig: null }));

    expect(html).not.toContain('24/7 power backup');
    expect(html).not.toContain('24×7');
    expect(html).not.toContain('24x7');
    expect(html).not.toContain('id="gallery"');
    expect(html).not.toContain('Premium Double-Sharing Suite');
    expect(html).not.toContain('Feedback-Driven Canteen');
    expect(html).not.toContain('Quiet Study Area');
    expect(html).not.toContain('Attached Bathroom');
    expect(html).not.toContain('AC / Ventilation');
    expect(html).not.toContain('Locker Facilities');
    expect(html).not.toContain('Now Open for Bookings');
    expect(html).not.toContain('Prime Location');
    expect(html).not.toContain('3 Meals/Day');
    expect(html).not.toContain('High-Speed WiFi');
    expect(html).not.toContain('RO Water');
    expect(html).not.toContain('123 Main Road');
    expect(html).not.toContain('560001');
    expect(html).not.toContain('Premium PG Living');
    expect(html).not.toContain('₹8,000');
    expect(html).not.toContain('₹6,500');
    expect(html).not.toContain('₹5,000');
  });

  it('renders what the owner entered and still no fixed claims', () => {
    const html = renderToStaticMarkup(
      createElement(LandingPageContent, {
        initialConfig: {
          pgName: 'Sample House',
          tagline: 'Owner tagline',
          phone: '+910000000001',
          email: 'stay@example.com',
          address: {
            line1: '1 Example Lane',
            city: 'Pune',
            state: 'MH',
            pincode: '411001',
          },
          amenities: ['Solar Water'],
          roomPricing: { sharing2: 12345, sharing3: 11111, sharing4: 9999 },
          landingHeroHeadline: 'Owner headline',
          landingHeroSubline: 'Owner subline',
          testimonials: [],
          demoMode: true,
        },
      }),
    );

    expect(html).toContain('Sample House');
    expect(html).toContain('Owner tagline');
    expect(html).toContain('Owner headline');
    expect(html).toContain('Owner subline');
    expect(html).toContain('Solar Water');
    expect(html).toContain('12,345');
    expect(html).toContain('1 Example Lane');
    expect(html).toContain('+910000000001');
    expect(html).toContain('stay@example.com');
    expect(html).not.toContain('24/7 power backup');
    expect(html).not.toContain('Feedback-Driven Canteen');
    expect(html).not.toContain('Attached Bathroom');
  });
});
