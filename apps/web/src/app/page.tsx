'use client';

import { useState, useEffect, useMemo, useSyncExternalStore } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  Menu,
  X,
  Phone,
  MapPin,
  Star,
  Shield,
  Zap,
  Send,
  Check,
  Mail,
  Instagram,
  Facebook,
  Youtube,
  ArrowRight,
  ExternalLink,
  Wifi,
  Droplets,
  Sparkles,
  ChefHat,
  BookOpen,
  Lock,
  Pause,
  Play,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { normalizeInPhone } from '@/lib/phone';
import { fadeInUp, staggerContainer, fadeScaleIn } from '@/lib/animations';
import type { IAppConfigPublic } from '@pg/types';

const TENANT_APP_URL = process.env.NEXT_PUBLIC_TENANT_APP_URL ?? '';

const emptySubscribe = () => () => {};

function useIsClient() {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

// ── Animated Hero Background (Geometric Floating Shapes) ──

function HeroBackground({ isPaused }: { isPaused: boolean }) {
  const prefersReducedMotion = useReducedMotion();
  const isClient = useIsClient();

  // Safe during SSR/hydration: keep shapes static until client mount so server
  // and initial client renders match and reduced-motion users never see a flash.
  const shouldAnimate = isClient && !isPaused && !prefersReducedMotion;

  // Static geometry — no runtime random, stable across SSR/hydration
  const shapes = useMemo(
    () => [
      { cx: 82, cy: 18, r: 40, opacity: 0.08, delay: 0 },
      { cx: 12, cy: 72, r: 56, opacity: 0.06, delay: 0.3 },
      { cx: 74, cy: 88, r: 28, opacity: 0.1, delay: 0.6 },
      { cx: 94, cy: 42, r: 18, opacity: 0.07, delay: 0.9 },
      // Rectangles
      { x: 88, y: 12, w: 34, h: 34, rx: 8, opacity: 0.06, delay: 0.15 },
      { x: 8, y: 48, w: 24, h: 24, rx: 6, opacity: 0.09, delay: 0.45 },
      { x: 66, y: 64, w: 20, h: 20, rx: 4, opacity: 0.07, delay: 0.75 },
    ],
    [],
  );

  return (
    <svg
      className="absolute inset-0 h-full w-full"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden="true"
      data-hero-bg-state={shouldAnimate ? 'playing' : 'paused'}
    >
      {shapes.map((s, i) => {
        if ('r' in s) {
          return (
            <motion.circle
              key={i}
              cx={s.cx}
              cy={s.cy}
              r={s.r}
              fill="white"
              initial={{ opacity: s.opacity, scale: 1 }}
              animate={
                shouldAnimate
                  ? { opacity: s.opacity, scale: [0.9, 1.1, 0.9] }
                  : { opacity: s.opacity, scale: 1 }
              }
              transition={
                shouldAnimate
                  ? {
                      duration: 6 + i * 1.2,
                      repeat: Infinity,
                      repeatType: 'reverse',
                      ease: 'easeInOut',
                      delay: s.delay,
                    }
                  : { duration: prefersReducedMotion ? 0 : 0.2 }
              }
            />
          );
        }
        return (
          <motion.rect
            key={i}
            x={s.x}
            y={s.y}
            width={s.w}
            height={s.h}
            rx={s.rx}
            fill="white"
            initial={{ opacity: s.opacity, rotate: 0 }}
            animate={
              shouldAnimate
                ? { opacity: s.opacity, rotate: [0, 8, -4, 0] }
                : { opacity: s.opacity, rotate: 0 }
            }
            transition={
              shouldAnimate
                ? {
                    duration: 8 + i * 1.5,
                    repeat: Infinity,
                    repeatType: 'reverse',
                    ease: 'easeInOut',
                    delay: s.delay,
                  }
                : { duration: prefersReducedMotion ? 0 : 0.2 }
            }
          />
        );
      })}
    </svg>
  );
}

// ── Section wrapper with stagger animation ─────────────

function Section({
  id,
  className = '',
  children,
}: {
  id?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <motion.section
      id={id}
      variants={staggerContainer}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, margin: '-80px' }}
      className={className}
    >
      {children}
    </motion.section>
  );
}

// ── Amenity icon resolver ──────────────────────────────

function getAmenityIcon(label: string) {
  const lower = label.toLowerCase();
  if (lower.includes('wifi')) return <Wifi className="h-5 w-5" />;
  if (lower.includes('water') || lower.includes('ro')) return <Droplets className="h-5 w-5" />;
  if (lower.includes('food') || lower.includes('meal') || lower.includes('canteen'))
    return <ChefHat className="h-5 w-5" />;
  if (lower.includes('security') || lower.includes('cctv')) return <Lock className="h-5 w-5" />;
  if (lower.includes('clean') || lower.includes('housekeeping'))
    return <Sparkles className="h-5 w-5" />;
  if (lower.includes('study') || lower.includes('library')) return <BookOpen className="h-5 w-5" />;
  if (lower.includes('power') || lower.includes('electricity')) return <Zap className="h-5 w-5" />;
  if (lower.includes('laundry') || lower.includes('washing')) return <Shield className="h-5 w-5" />;
  return <Check className="h-5 w-5" />;
}

// ── Landing Page ───────────────────────────────────────

export default function LandingPage() {
  const prefersReducedMotion = useReducedMotion();
  const isClient = useIsClient();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isHeroPaused, setIsHeroPaused] = useState(false);
  const [formSent, setFormSent] = useState(false);
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [messageText, setMessageText] = useState('');
  const [config, setConfig] = useState<IAppConfigPublic | null>(null);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    fetch(`${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000/api/v1'}/app-config`)
      .then((r) => r.json())
      .then((res) => {
        if (res.success) setConfig(res.data);
      })
      .catch(() => {});
  }, []);

  // Navbar scroll effect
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
  const mapsEmbedUrl = config?.googleMapsEmbedUrl;
  const social = config?.socialLinks;
  const heroBgUrl = config?.heroImageUrl;

  const handleEnquireClick = (sharingType: string) => {
    setMessageText(
      `Hi, I am interested in checking availability for a ${sharingType} sharing room.`,
    );
    document
      .getElementById('contact')
      ?.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
  };

  const handleEnquiry = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSubmitting(true);
    setFormError('');
    const form = e.currentTarget;
    const name = (form.elements.namedItem('name') as HTMLInputElement).value.trim();
    const phoneRaw = (form.elements.namedItem('phone') as HTMLInputElement).value;
    const email = (form.elements.namedItem('email') as HTMLInputElement).value.trim();
    const message = (form.elements.namedItem('message') as HTMLTextAreaElement).value;
    const sharingEl = form.elements.namedItem('preferredSharing') as HTMLSelectElement | null;
    const preferredSharing = (sharingEl?.value || '2') as '2' | '3' | '4' | 'single';
    const phone = normalizeInPhone(phoneRaw);

    if (!/^\+91[6-9]\d{9}$/.test(phone)) {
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
      phone,
      preferredSharing,
      message: message || '',
    };
    if (email) payload.email = email;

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
      {/* ── Nav ──────────────────────────────────── */}
      <header
        className={`sticky top-0 z-50 border-b transition-all duration-(--transition-duration-slow) ${
          scrolled
            ? 'border-b-(--border-color) bg-(--glass-bg-strong) shadow-(--shadow-sm) backdrop-blur-(--glass-blur-strong)'
            : 'border-b-transparent bg-(--glass-bg) backdrop-blur-(--glass-blur)'
        }`}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <Link href="/" className="group flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-(--color-brand-500) shadow-(--shadow-sm) transition-all duration-(--transition-duration) group-hover:scale-105 group-hover:shadow-(--shadow-md)">
              <span className="text-xs font-bold tracking-tight text-white">A</span>
            </div>
            <span className="text-lg font-bold tracking-tight text-(--color-text-primary)">
              {pgName}
            </span>
          </Link>

          {/* Desktop nav */}
          <nav className="hidden items-center gap-1 md:flex">
            {['amenities', 'rooms', 'gallery', 'testimonials', 'contact'].map((link) => (
              <a
                key={link}
                href={`#${link}`}
                className="text-13 rounded-lg px-3 py-1.5 font-medium text-(--color-text-secondary) transition-colors duration-(--transition-duration) hover:bg-(--color-surface-100) hover:text-(--color-text-primary)"
              >
                {link.charAt(0).toUpperCase() + link.slice(1)}
              </a>
            ))}
            {TENANT_APP_URL && (
              <Button variant="primary" size="sm" onClick={handleTenantApp} className="ml-2">
                <ExternalLink className="h-3.5 w-3.5" />
                Tenants & Guardians
              </Button>
            )}
          </nav>

          {/* Mobile hamburger */}
          <button
            className="rounded-lg border border-(--border-color) p-2 text-(--color-text-secondary) transition-colors hover:bg-(--color-surface-100) md:hidden"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label="Toggle menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Mobile nav */}
        {mobileOpen && (
          <div className="space-y-1 border-t border-t-(--border-color) bg-(--color-surface-100) px-4 py-4 md:hidden">
            {['amenities', 'rooms', 'gallery', 'testimonials', 'contact'].map((link) => (
              <a
                key={link}
                href={`#${link}`}
                className="text-13 block rounded-lg px-3 py-2.5 font-medium text-(--color-text-secondary) transition-colors hover:bg-(--color-surface-50) hover:text-(--color-text-primary)"
                onClick={() => setMobileOpen(false)}
              >
                {link.charAt(0).toUpperCase() + link.slice(1)}
              </a>
            ))}
            {TENANT_APP_URL && (
              <div className="pt-2">
                <Button
                  variant="primary"
                  className="w-full"
                  onClick={() => {
                    setMobileOpen(false);
                    handleTenantApp();
                  }}
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Tenants & Guardians
                </Button>
              </div>
            )}
          </div>
        )}
      </header>

      {/* ── Hero (Theme-aware + Geometric Animated BG) ── */}
      <section className="relative overflow-hidden border-b border-b-(--color-brand-600) bg-(--color-brand-500)">
        {/* Animated geometric background */}
        <HeroBackground isPaused={isHeroPaused} />

        {/* Pause/Play background animation control (WCAG 2.2 SC 2.2.2) */}
        <div className="absolute top-4 right-4 z-20">
          <button
            type="button"
            aria-pressed={isHeroPaused}
            aria-label={isHeroPaused ? 'Play background animation' : 'Pause background animation'}
            onClick={() => setIsHeroPaused((prev) => !prev)}
            className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-medium text-white backdrop-blur-sm transition-colors hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-(--color-brand-500) focus-visible:outline-none"
          >
            {isHeroPaused ? (
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Pause className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{isHeroPaused ? 'Play' : 'Pause'}</span>
          </button>
        </div>

        {/* Optional hero image overlay */}
        {heroBgUrl && (
          <div
            className="absolute inset-0 bg-cover bg-center opacity-15"
            style={{ backgroundImage: `url(${heroBgUrl})` }}
          />
        )}

        <div className="relative z-10 mx-auto max-w-3xl px-4 py-20 text-center md:py-32">
          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6, ease: 'easeOut' }}
            className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-1.5"
          >
            <span
              className={
                isClient && !isHeroPaused && !prefersReducedMotion
                  ? 'h-2 w-2 animate-pulse rounded-full bg-(--color-success-400)'
                  : 'h-2 w-2 rounded-full bg-(--color-success-400)'
              }
            />
            <span className="text-xs font-semibold text-white/90">Now Open for Bookings</span>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
            className="text-3xl leading-tight font-bold tracking-tight text-white md:text-5xl lg:text-6xl"
          >
            {headline}
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="text-15 mx-auto mt-4 max-w-xl leading-relaxed text-(--color-brand-100) md:text-base"
          >
            {subline}
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row"
          >
            <a href="#contact">
              <Button variant="secondary" size="lg">
                Book a Visit
                <ArrowRight className="h-4 w-4" />
              </Button>
            </a>
            <a href="#rooms">
              <Button variant="hero" size="lg">
                View Rooms & Pricing
              </Button>
            </a>
            {TENANT_APP_URL && (
              <Button variant="hero" size="lg" onClick={handleTenantApp}>
                <ExternalLink className="h-4 w-4" />
                App Login
              </Button>
            )}
          </motion.div>

          {/* Quick Stats */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="mx-auto mt-12 grid max-w-md grid-cols-3 gap-4"
          >
            {[
              { val: '99%', label: 'Occupancy' },
              { val: '4.8', label: 'Avg Rating' },
              { val: '24x7', label: 'Security' },
            ].map((s, i) => (
              <div
                key={i}
                className="rounded-xl border border-white/10 bg-white/5 px-2 py-3 backdrop-blur-sm"
              >
                <p className="text-xl font-bold text-white tabular-nums">{s.val}</p>
                <p className="text-3xs font-semibold tracking-wider text-(--color-brand-200) uppercase">
                  {s.label}
                </p>
              </div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* ── Amenities ─────────────────────────────── */}
      <Section id="amenities" className="mx-auto max-w-6xl px-4 py-20 md:py-28">
        <motion.div variants={fadeInUp} className="mb-12 text-center">
          <p className="text-2xs mb-2 font-bold tracking-widest text-(--color-brand-500) uppercase">
            Amenities
          </p>
          <h2 className="text-3xl font-bold tracking-tight md:text-4xl">Everything included</h2>
          <p className="text-15 mx-auto mt-3 max-w-lg leading-relaxed text-(--color-text-secondary)">
            Everything you need for a comfortable, stress-free stay at {pgName}.
          </p>
        </motion.div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {amenities.map((amenity, i) => (
            <motion.div
              key={i}
              variants={fadeInUp}
              className="group rounded-xl border border-(--border-color) bg-(--color-surface-100) p-5 text-center shadow-(--shadow-sm) transition-all duration-(--transition-duration) hover:-translate-y-0.5 hover:shadow-(--shadow-md)"
            >
              <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-(--border-color) bg-(--color-brand-50) text-(--color-brand-600) shadow-(--shadow-xs) transition-colors duration-(--transition-duration) group-hover:border-(--color-brand-500) group-hover:bg-(--color-brand-500) group-hover:text-white">
                {getAmenityIcon(amenity)}
              </div>
              <h3 className="text-13 font-semibold tracking-tight">{amenity}</h3>
            </motion.div>
          ))}
        </div>
      </Section>

      {/* ── Room Pricing ──────────────────────────── */}
      <Section
        id="rooms"
        className="border-y border-y-(--border-color) bg-(--color-surface-100) py-20 md:py-28"
      >
        <div className="mx-auto max-w-6xl px-4">
          <motion.div variants={fadeInUp} className="mb-12 text-center">
            <p className="text-2xs mb-2 font-bold tracking-widest text-(--color-brand-500) uppercase">
              Pricing
            </p>
            <h2 className="text-3xl font-bold tracking-tight md:text-4xl">
              Transparent, affordable plans
            </h2>
            <p className="text-15 mx-auto mt-3 max-w-lg leading-relaxed text-(--color-text-secondary)">
              Flexible sharing options designed around your budget and comfort.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
            {[2, 3, 4].map((share) => {
              const price =
                share === 2
                  ? roomPricing.sharing2
                  : share === 3
                    ? roomPricing.sharing3
                    : roomPricing.sharing4;
              const features =
                share === 2
                  ? ['Attached Bathroom', 'High-speed WiFi', 'AC / Ventilation']
                  : share === 3
                    ? ['Spacious Living Area', 'Attached Bathroom', 'High-speed WiFi']
                    : ['Budget Friendly', 'High-speed WiFi', 'Locker Facilities'];
              const isPopular = share === 3;

              return (
                <motion.div
                  key={share}
                  variants={fadeInUp}
                  className={`relative flex flex-col rounded-xl border bg-(--color-surface-50) p-6 shadow-(--shadow-md) transition-all duration-(--transition-duration) hover:-translate-y-0.5 hover:shadow-(--shadow-lg) ${
                    isPopular
                      ? 'border-(--color-brand-500) ring-1 ring-(--color-brand-500)'
                      : 'border-(--border-color)'
                  }`}
                >
                  {isPopular && (
                    <span className="text-3xs absolute -top-3 right-6 rounded-full border border-(--color-brand-400) bg-(--color-brand-500) px-3 py-0.5 font-bold tracking-wider text-white uppercase shadow-(--shadow-sm)">
                      Most Popular
                    </span>
                  )}

                  <div>
                    <h3 className="text-lg font-bold">{share} Sharing</h3>
                    <p className="text-13 mt-1 leading-relaxed text-(--color-text-muted)">
                      {share === 2
                        ? 'Double sharing occupancy'
                        : share === 3
                          ? 'Triple sharing occupancy'
                          : 'Quad sharing occupancy'}
                    </p>

                    <div className="my-5">
                      <span className="text-3xl font-bold tabular-nums">₹{price}</span>
                      <span className="text-13 font-medium text-(--color-text-muted)">
                        {' '}
                        / month
                      </span>
                    </div>

                    <ul className="mb-6 space-y-2">
                      {features.map((f, i) => (
                        <li
                          key={i}
                          className="text-13 flex items-center gap-2 font-medium text-(--color-text-secondary)"
                        >
                          <Check className="h-4 w-4 flex-shrink-0 text-(--color-success-500)" />
                          {f}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Button
                    variant={isPopular ? 'primary' : 'outline'}
                    className="mt-auto w-full"
                    onClick={() => handleEnquireClick(String(share))}
                  >
                    Enquire Now
                  </Button>
                </motion.div>
              );
            })}
          </div>
        </div>
      </Section>

      {/* ── Gallery ──────────────────────────────── */}
      <Section id="gallery" className="mx-auto max-w-6xl px-4 py-20 md:py-28">
        <motion.div variants={fadeInUp} className="mb-12 text-center">
          <p className="text-2xs mb-2 font-bold tracking-widest text-(--color-brand-500) uppercase">
            Gallery
          </p>
          <h2 className="text-3xl font-bold tracking-tight md:text-4xl">See it for yourself</h2>
          <p className="text-15 mx-auto mt-3 max-w-lg leading-relaxed text-(--color-text-secondary)">
            Take a virtual tour of our rooms, dining area, and facilities.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              img: '/images/gallery-suite.jpg',
              title: 'Premium Double-Sharing Suite',
              desc: 'Fully ventilated rooms with modern study desks and comfortable beds.',
            },
            {
              img: '/images/gallery-canteen.jpg',
              title: 'Feedback-Driven Canteen',
              desc: 'Hygienic dining setup serving home-style meals with daily feedback scoring.',
            },
            {
              img: null,
              title: 'Quiet Study Area',
              desc: 'Dedicated space for high-productivity workflow with 24/7 power backup.',
              bg: 'bg-(--color-brand-400)',
            },
          ].map((item, i) => (
            <motion.div
              key={i}
              variants={fadeInUp}
              className="group overflow-hidden rounded-xl border border-(--border-color) bg-(--color-surface-100) shadow-(--shadow-md) transition-all duration-(--transition-duration) hover:-translate-y-0.5 hover:shadow-(--shadow-lg)"
            >
              <div className="h-48 overflow-hidden bg-(--color-surface-200)">
                {item.img ? (
                  <Image
                    src={item.img}
                    alt={item.title}
                    width={600}
                    height={480}
                    unoptimized
                    className="h-full w-full object-cover transition-transform duration-(--duration-glacial) group-hover:scale-105"
                  />
                ) : (
                  <div
                    className={`flex h-full w-full items-center justify-center text-white ${item.bg}`}
                  >
                    <span className="text-lg font-bold tracking-widest uppercase">
                      {item.title.split(' ').pop()}
                    </span>
                  </div>
                )}
              </div>
              <div className="border-t border-t-(--border-color) p-4">
                <h3 className="text-15 font-bold text-(--color-text-primary)">{item.title}</h3>
                <p className="text-13 mt-1 leading-relaxed text-(--color-text-muted)">
                  {item.desc}
                </p>
              </div>
            </motion.div>
          ))}
        </div>
      </Section>

      {/* ── About ──────────────────────────────────── */}
      <Section
        id="about"
        className="border-y border-y-(--border-color) bg-(--color-surface-100) py-20 md:py-28"
      >
        <div className="mx-auto max-w-6xl px-4">
          <div className="grid grid-cols-1 items-center gap-12 md:grid-cols-2">
            <motion.div variants={fadeInUp}>
              <p className="text-2xs mb-2 font-bold tracking-widest text-(--color-brand-500) uppercase">
                About Us
              </p>
              <h2 className="text-3xl font-bold tracking-tight md:text-4xl">Why {pgName}?</h2>
              <p className="text-15 mt-4 leading-relaxed text-(--color-text-secondary)">
                We provide premium paying guest accommodations designed for working professionals
                and students who value comfort, convenience, and community. Our properties are
                strategically located near major business hubs and educational institutions.
              </p>
              <p className="text-15 mt-3 leading-relaxed text-(--color-text-secondary)">
                Every room is fully furnished with modern amenities including high-speed internet,
                attached bathrooms, and 24/7 power backup. We take pride in our transparent billing
                and responsive management.
              </p>
              <div className="text-13 mt-6 flex items-center gap-6 font-semibold text-(--color-text-muted)">
                <span className="flex items-center gap-1.5">
                  <MapPin className="h-4 w-4 text-(--color-brand-500)" />
                  Prime Location
                </span>
                <span className="flex items-center gap-1.5">
                  <Phone className="h-4 w-4 text-(--color-brand-500)" />
                  24×7 Support
                </span>
              </div>
            </motion.div>

            <motion.div
              variants={fadeScaleIn}
              className="rounded-xl border border-(--color-brand-400) bg-(--color-brand-500) p-8 text-center text-white shadow-(--shadow-lg)"
            >
              <p className="text-5xl font-bold">500+</p>
              <p className="text-13 mt-1 font-medium text-(--color-brand-100)">Happy Residents</p>
              <div className="mt-8 grid grid-cols-2 gap-3">
                {[
                  { val: '99%', label: 'Occupancy' },
                  { val: '4.8', label: 'Avg Rating' },
                  { val: '24×7', label: 'Security' },
                  { val: '3', label: 'Meals/Day' },
                ].map((s, i) => (
                  <div key={i} className="rounded-lg border border-white/15 bg-white/10 p-3">
                    <p className="text-2xl font-bold">{s.val}</p>
                    <p className="text-2xs font-semibold tracking-wider text-(--color-brand-200) uppercase">
                      {s.label}
                    </p>
                  </div>
                ))}
              </div>
            </motion.div>
          </div>
        </div>
      </Section>

      {/* ── Testimonials ──────────────────────────── */}
      <Section id="testimonials" className="mx-auto max-w-6xl px-4 py-20 md:py-28">
        <motion.div variants={fadeInUp} className="mb-12 text-center">
          <p className="text-2xs mb-2 font-bold tracking-widest text-(--color-brand-500) uppercase">
            Testimonials
          </p>
          <h2 className="text-3xl font-bold tracking-tight md:text-4xl">Loved by residents</h2>
          <p className="text-15 mx-auto mt-3 max-w-lg leading-relaxed text-(--color-text-secondary)">
            Real feedback from working professionals and students at {pgName}.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
          {testimonials.map((t, i) => (
            <motion.div
              key={i}
              variants={fadeInUp}
              className="flex flex-col rounded-xl border border-(--border-color) bg-(--color-surface-100) p-6 shadow-(--shadow-md) transition-all duration-(--transition-duration) hover:shadow-(--shadow-lg)"
            >
              <div className="mb-3 flex gap-0.5 text-(--color-warning-500)">
                {Array.from({ length: t.rating }).map((_, idx) => (
                  <Star key={idx} className="h-4 w-4" fill="currentColor" />
                ))}
              </div>
              <p className="text-15 flex-1 leading-relaxed text-(--color-text-secondary) italic">
                &ldquo;{t.quote}&rdquo;
              </p>
              <div className="mt-4 flex items-center justify-between border-t border-t-(--color-surface-200) pt-4">
                <span className="text-13 font-bold text-(--color-text-primary)">{t.name}</span>
                {t.occupation && (
                  <span className="text-12 font-medium text-(--color-text-muted)">
                    {t.occupation}
                  </span>
                )}
              </div>
            </motion.div>
          ))}
        </div>
      </Section>

      {/* ── Contact ───────────────────────────────── */}
      <Section
        id="contact"
        className="border-t border-t-(--border-color) bg-(--color-surface-100) py-20 md:py-28"
      >
        <div className="mx-auto max-w-6xl px-4">
          <div className="grid grid-cols-1 gap-12 md:grid-cols-2">
            <motion.div variants={fadeInUp} className="space-y-6">
              <div>
                <p className="text-2xs mb-2 font-bold tracking-widest text-(--color-brand-500) uppercase">
                  Contact
                </p>
                <h2 className="text-3xl font-bold tracking-tight">Get in touch</h2>
                <p className="text-15 mt-2 leading-relaxed text-(--color-text-secondary)">
                  Drop by for a visit! We are centrally located and easy to reach.
                </p>
              </div>

              <div className="h-72 overflow-hidden rounded-xl border border-(--border-color) bg-(--color-surface-200) shadow-(--shadow-md)">
                {mapsEmbedUrl ? (
                  <iframe
                    title="Google Maps Location"
                    src={mapsEmbedUrl}
                    className="h-full w-full border-none"
                    allowFullScreen
                    loading="lazy"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center p-8 text-center">
                    <MapPin className="mb-2 h-8 w-8 text-(--color-brand-500)" />
                    <span className="text-13 font-semibold text-(--color-text-primary)">
                      {address.line1}
                    </span>
                    <span className="text-12 mt-1 text-(--color-text-muted)">
                      {address.city}, {address.state} - {address.pincode}
                    </span>
                  </div>
                )}
              </div>

              <div className="text-13 flex flex-col gap-2 font-medium text-(--color-text-secondary)">
                <span className="flex items-center gap-2">
                  <Phone className="h-4 w-4 text-(--color-brand-500)" />
                  {phone}
                </span>
                <span className="flex items-center gap-2">
                  <Mail className="h-4 w-4 text-(--color-brand-500)" />
                  {email}
                </span>
              </div>
            </motion.div>

            <motion.div variants={fadeInUp}>
              {formSent ? (
                <div className="rounded-xl border border-(--color-success-200) bg-(--color-success-50) p-8 text-center shadow-(--shadow-md)">
                  <Check className="mx-auto h-10 w-10 text-(--color-success-500)" />
                  <h3 className="mt-3 text-lg font-bold text-(--color-success-700)">Thank You!</h3>
                  <p className="text-13 mt-1 leading-relaxed text-(--color-success-600)">
                    We have received your enquiry and will get back to you shortly.
                  </p>
                </div>
              ) : (
                <form
                  onSubmit={handleEnquiry}
                  className="space-y-4 rounded-xl border border-(--border-color) bg-(--color-surface-50) p-6 shadow-(--shadow-md)"
                >
                  <Input label="Full Name" name="name" placeholder="John Doe" required />
                  <Input
                    label="Phone Number"
                    name="phone"
                    type="tel"
                    placeholder="+91 98765 43210"
                    required
                  />
                  <Input
                    label="Email Address"
                    name="email"
                    type="email"
                    placeholder="john@example.com"
                  />
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="preferredSharing"
                      className="text-13 font-semibold text-(--color-text-primary)"
                    >
                      Preferred sharing
                    </label>
                    <select
                      id="preferredSharing"
                      name="preferredSharing"
                      defaultValue="2"
                      className="w-full rounded-lg border border-(--border-color) bg-(--color-surface-50) px-3.5 py-2 text-sm font-medium text-(--color-text-primary) focus:border-(--color-brand-500) focus:ring-2 focus:ring-(--color-brand-400) focus:outline-none"
                    >
                      <option value="2">2 Sharing</option>
                      <option value="3">3 Sharing</option>
                      <option value="4">4 Sharing</option>
                      <option value="single">Single</option>
                    </select>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="message"
                      className="text-13 font-semibold text-(--color-text-primary)"
                    >
                      Message
                    </label>
                    <textarea
                      id="message"
                      name="message"
                      rows={4}
                      value={messageText}
                      onChange={(e) => setMessageText(e.target.value)}
                      placeholder="Tell us about your requirements..."
                      className="w-full resize-none rounded-lg border border-(--border-color) bg-(--color-surface-50) px-3.5 py-2 text-sm font-medium text-(--color-text-primary) transition-all duration-(--transition-duration) placeholder:text-(--color-text-muted) focus:border-(--color-brand-500) focus:ring-2 focus:ring-(--color-brand-400) focus:outline-none"
                    />
                  </div>
                  {formError && (
                    <p className="text-12 font-medium text-(--color-danger-600)">{formError}</p>
                  )}
                  <Button type="submit" loading={isSubmitting} size="lg" className="w-full">
                    <Send className="h-4 w-4" />
                    Send Enquiry
                  </Button>
                </form>
              )}
            </motion.div>
          </div>
        </div>
      </Section>

      {/* ── Footer ────────────────────────────────── */}
      <footer className="border-t border-t-(--border-color) bg-(--color-surface-900) text-(--color-surface-400)">
        <div className="mx-auto max-w-6xl px-4 py-8">
          <div className="flex flex-col items-center justify-between gap-4 md:flex-row">
            <span className="text-lg font-bold tracking-tight text-white">{pgName}</span>
            <nav className="text-13 flex items-center gap-6 font-medium">
              {['amenities', 'rooms', 'gallery', 'testimonials'].map((link) => (
                <a
                  key={link}
                  href={`#${link}`}
                  className="transition-colors duration-(--transition-duration) hover:text-white"
                >
                  {link.charAt(0).toUpperCase() + link.slice(1)}
                </a>
              ))}
            </nav>
            <p className="text-12">
              &copy; {new Date().getFullYear()} {pgName}. All rights reserved.
            </p>
          </div>
          {social && (
            <div className="mt-4 flex justify-center gap-4 border-t border-t-(--color-surface-700) pt-4">
              {social.instagram && (
                <a
                  href={social.instagram}
                  className="transition-colors duration-(--transition-duration) hover:text-white"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Instagram className="h-4 w-4" />
                </a>
              )}
              {social.facebook && (
                <a
                  href={social.facebook}
                  className="transition-colors duration-(--transition-duration) hover:text-white"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Facebook className="h-4 w-4" />
                </a>
              )}
              {social.whatsapp && (
                <a
                  href={social.whatsapp}
                  className="transition-colors duration-(--transition-duration) hover:text-white"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Phone className="h-4 w-4" />
                </a>
              )}
              {social.youtube && (
                <a
                  href={social.youtube}
                  className="transition-colors duration-(--transition-duration) hover:text-white"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Youtube className="h-4 w-4" />
                </a>
              )}
            </div>
          )}
        </div>
      </footer>
    </div>
  );
}
