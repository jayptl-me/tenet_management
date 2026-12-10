'use client';

import { useState, useEffect } from 'react';
import { normalizeInPhone } from '@/lib/phone';
import { useApiQuery } from '@/hooks/useApiQuery';
import type { IAppConfigPublic } from '@pg/types';
import { LandingHeader } from './_components/LandingHeader';
import { HeroSection } from './_components/HeroSection';
import { ShowcaseSections } from './_components/ShowcaseSections';
import { ContactAndFooter } from './_components/ContactAndFooter';

const TENANT_APP_URL = process.env.NEXT_PUBLIC_TENANT_APP_URL ?? '';

export default function LandingPage() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [formSent, setFormSent] = useState(false);
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [messageText, setMessageText] = useState('');
  const [scrolled, setScrolled] = useState(false);

  const { data: config = null } = useApiQuery<IAppConfigPublic>(
    ['app-config', 'public'],
    'app-config',
    { retry: false },
  );

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const pgName = config?.pgName || 'Apex PG';
  const headline = config?.landingHeroHeadline || 'Premium PG Living, Effortlessly Managed';
  const subline =
    config?.landingHeroSubline ||
    'Safe, comfortable, and well-managed paying guest accommodations with transparent billing, real-time updates, and zero hassle.';
  const phone = config?.phone || '+91 98765 43210';
  const email = config?.email || 'hello@apexpg.com';
  const address = config?.address || {
    line1: '123 Main Road',
    city: 'Bangalore',
    state: 'Karnataka',
    pincode: '560001',
  };
  const amenities = config?.amenities?.length
    ? config.amenities
    : ['High-Speed WiFi', 'Washing Machine', 'Fridge', 'RO Water', 'Housekeeping', '24/7 Security'];
  const roomPricing = config?.roomPricing || {
    sharing2: 8000,
    sharing3: 6500,
    sharing4: 5000,
  };
  const testimonials = config?.testimonials?.length
    ? config.testimonials
    : [
        {
          name: 'Rahul Sharma',
          occupation: 'Software Engineer',
          rating: 5,
          quote: 'Best PG experience in Bangalore! Super clean rooms, and the food is great.',
        },
        {
          name: 'Priya Mehta',
          occupation: 'Product Designer',
          rating: 4,
          quote:
            'Highly recommend! The management is very responsive, and the amenities are well-maintained.',
        },
      ];

  const handleEnquireClick = (sharingType: string) => {
    setMessageText(
      `Hi, I am interested in a ${sharingType}-sharing room at ${pgName}. Please share availability and visit timings.`,
    );
    document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleEnquiry = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSubmitting(true);
    setFormError('');
    const form = e.currentTarget;
    const name = (form.elements.namedItem('name') as HTMLInputElement).value.trim();
    const phoneRaw = (form.elements.namedItem('phone') as HTMLInputElement).value;
    const emailVal = (form.elements.namedItem('email') as HTMLInputElement).value.trim();
    const message = (form.elements.namedItem('message') as HTMLTextAreaElement).value;
    const sharingEl = form.elements.namedItem('preferredSharing') as HTMLSelectElement | null;
    const preferredSharing = (sharingEl?.value || '2') as '2' | '3' | '4' | 'single';
    const normalizedPhone = normalizeInPhone(phoneRaw);

    if (!/^\+91[6-9]\d{9}$/.test(normalizedPhone)) {
      setFormError('Please enter a valid 10-digit Indian mobile number.');
      setIsSubmitting(false);
      return;
    }
    if (name.length < 2) {
      setFormError('Please enter your full name.');
      setIsSubmitting(false);
      return;
    }

    const payload: Record<string, string> = {
      name,
      phone: normalizedPhone,
      preferredSharing,
      message: message || '',
    };
    if (emailVal) payload.email = emailVal;

    try {
      const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000/api/v1';
      const res = await fetch(`${API_BASE}/enquiries`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error('Failed to submit');
      setFormSent(true);
      form.reset();
    } catch {
      setFormError('Something went wrong. Please try again or call us directly.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTenantApp = () => {
    if (TENANT_APP_URL) {
      window.open(TENANT_APP_URL, '_noopener');
    }
  };

  return (
    <div className="min-h-screen bg-(--color-surface-50) text-(--color-text-primary) transition-colors duration-(--transition-duration)">
      <LandingHeader
        pgName={pgName}
        scrolled={scrolled}
        mobileOpen={mobileOpen}
        onToggleMobile={() => setMobileOpen(!mobileOpen)}
        onCloseMobile={() => setMobileOpen(false)}
        tenantAppUrl={TENANT_APP_URL}
        onTenantApp={handleTenantApp}
      />

      <HeroSection
        headline={headline}
        subline={subline}
        heroBgUrl={config?.heroImageUrl}
        tenantAppUrl={TENANT_APP_URL}
        onTenantApp={handleTenantApp}
      />

      <ShowcaseSections
        pgName={pgName}
        amenities={amenities}
        roomPricing={roomPricing}
        testimonials={testimonials}
        onEnquireClick={handleEnquireClick}
      />

      <ContactAndFooter
        pgName={pgName}
        phone={phone}
        email={email}
        address={address}
        mapsEmbedUrl={config?.googleMapsEmbedUrl}
        social={config?.socialLinks}
        formSent={formSent}
        formError={formError}
        isSubmitting={isSubmitting}
        messageText={messageText}
        onMessageChange={setMessageText}
        onSubmitEnquiry={handleEnquiry}
      />
    </div>
  );
}
