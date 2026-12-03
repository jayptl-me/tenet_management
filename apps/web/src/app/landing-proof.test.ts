import { describe, expect, it } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import LandingPage from './page';

describe('landing page proof', () => {
  it('renders no testimonials section or invented people for an empty config', () => {
    const html = renderToStaticMarkup(createElement(LandingPage));
    expect(html).not.toContain('id="testimonials"');
    expect(html).not.toContain('Rahul Sharma');
    expect(html).not.toContain('Priya Mehta');
    expect(html).not.toContain('99%');
    expect(html).not.toContain('4.8');
    expect(html).not.toContain('500+');
    expect(html).not.toMatch(/\d[\d,.]*\s*(?:\+|k|K)?\s*(?:Happy\s+)?Residents/);
    expect(html).not.toMatch(/\b\d{1,3}\s*%\s*(?:occupancy|Occupied)/i);
  });
});
