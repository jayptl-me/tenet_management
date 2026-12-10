'use client';

import Image from 'next/image';
import {
  Phone,
  MapPin,
  Star,
  Shield,
  Zap,
  Check,
  Wifi,
  Droplets,
  Sparkles,
  ChefHat,
  BookOpen,
  Lock,
} from 'lucide-react';
import { motion } from 'motion/react';
import { Button } from '@/components/ui/Button';
import { fadeInUp, staggerContainer, fadeScaleIn } from '@/lib/animations';

export function LandingSection({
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

interface ShowcaseSectionsProps {
  pgName: string;
  amenities: string[];
  roomPricing: { sharing2: number; sharing3: number; sharing4: number };
  testimonials: Array<{ name: string; occupation?: string; rating: number; quote: string }>;
  onEnquireClick: (sharingType: string) => void;
}

export function ShowcaseSections({
  pgName,
  amenities,
  roomPricing,
  testimonials,
  onEnquireClick,
}: ShowcaseSectionsProps) {
  return (
    <>
      <LandingSection id="amenities" className="mx-auto max-w-6xl px-4 py-20 md:py-28">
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
      </LandingSection>

      <LandingSection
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
                    onClick={() => onEnquireClick(String(share))}
                  >
                    Enquire Now
                  </Button>
                </motion.div>
              );
            })}
          </div>
        </div>
      </LandingSection>

      <LandingSection id="gallery" className="mx-auto max-w-6xl px-4 py-20 md:py-28">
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
      </LandingSection>

      <LandingSection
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
                  24x7 Support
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
                  { val: '24x7', label: 'Security' },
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
      </LandingSection>

      <LandingSection id="testimonials" className="mx-auto max-w-6xl px-4 py-20 md:py-28">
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
      </LandingSection>
    </>
  );
}
