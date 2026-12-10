'use client';

import { useMemo } from 'react';
import { ArrowRight, ExternalLink } from 'lucide-react';
import { motion } from 'motion/react';
import { Button } from '@/components/ui/Button';

function HeroBackground() {
  const shapes = useMemo(
    () => [
      { cx: 82, cy: 18, r: 40, opacity: 0.08, delay: 0 },
      { cx: 12, cy: 72, r: 56, opacity: 0.06, delay: 0.3 },
      { cx: 74, cy: 88, r: 28, opacity: 0.1, delay: 0.6 },
      { cx: 94, cy: 42, r: 18, opacity: 0.07, delay: 0.9 },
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
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: s.opacity, scale: [0.9, 1.1, 0.9] }}
              transition={{
                duration: 6 + i * 1.2,
                repeat: Infinity,
                repeatType: 'reverse',
                ease: 'easeInOut',
                delay: s.delay,
              }}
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
            initial={{ opacity: 0, rotate: -10 }}
            animate={{ opacity: s.opacity, rotate: [0, 8, -4, 0] }}
            transition={{
              duration: 8 + i * 1.5,
              repeat: Infinity,
              repeatType: 'reverse',
              ease: 'easeInOut',
              delay: s.delay,
            }}
          />
        );
      })}
    </svg>
  );
}

interface HeroSectionProps {
  headline: string;
  subline: string;
  heroBgUrl?: string;
  tenantAppUrl: string;
  onTenantApp: () => void;
}

export function HeroSection({
  headline,
  subline,
  heroBgUrl,
  tenantAppUrl,
  onTenantApp,
}: HeroSectionProps) {
  return (
    <section className="relative overflow-hidden border-b border-b-(--color-brand-600) bg-(--color-brand-500)">
      <HeroBackground />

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
          <span className="h-2 w-2 animate-pulse rounded-full bg-(--color-success-400)" />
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
          {tenantAppUrl && (
            <Button variant="hero" size="lg" onClick={onTenantApp}>
              <ExternalLink className="h-4 w-4" />
              App Login
            </Button>
          )}
        </motion.div>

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
  );
}
