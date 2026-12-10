'use client';

import type { FormEvent } from 'react';
import { Phone, MapPin, Mail, Send, Check, Instagram, Facebook, Youtube } from 'lucide-react';
import { motion } from 'motion/react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { fadeInUp } from '@/lib/animations';
import { LandingSection } from './ShowcaseSections';

interface ContactAndFooterProps {
  pgName: string;
  phone: string;
  email: string;
  address: { line1?: string; city?: string; state?: string; pincode?: string };
  mapsEmbedUrl?: string;
  social?: { instagram?: string; facebook?: string; whatsapp?: string; youtube?: string };
  formSent: boolean;
  formError: string;
  isSubmitting: boolean;
  messageText: string;
  onMessageChange: (val: string) => void;
  onSubmitEnquiry: (e: FormEvent<HTMLFormElement>) => void;
}

export function ContactAndFooter({
  pgName,
  phone,
  email,
  address,
  mapsEmbedUrl,
  social,
  formSent,
  formError,
  isSubmitting,
  messageText,
  onMessageChange,
  onSubmitEnquiry,
}: ContactAndFooterProps) {
  return (
    <>
      <LandingSection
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
                  onSubmit={onSubmitEnquiry}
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
                      onChange={(e) => onMessageChange(e.target.value)}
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
      </LandingSection>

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
    </>
  );
}
