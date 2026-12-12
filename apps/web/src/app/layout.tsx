import type { Metadata } from 'next';
import {
  DM_Sans,
  Fira_Code,
  IBM_Plex_Mono,
  Inter,
  JetBrains_Mono,
  Plus_Jakarta_Sans,
  Poppins,
  Syne,
} from 'next/font/google';
import './globals.css';
import { ThemeProvider } from '@/themes/ThemeProvider';
import ServerWakeupOverlay from '@/components/shared/ServerWakeupOverlay';
import AppProviders from '@/components/shared/AppProviders';

const syne = Syne({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-syne',
});
const dmSans = DM_Sans({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-dm-sans',
});
const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-jetbrains-mono',
});
const poppins = Poppins({
  weight: ['400', '500', '600', '700', '800'],
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-poppins',
});
const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});
const firaCode = Fira_Code({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-fira-code',
});
const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-plus-jakarta-sans',
});
const ibmPlexMono = IBM_Plex_Mono({
  weight: ['400', '500', '600', '700'],
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-ibm-plex-mono',
});

const fontVariables = [
  syne.variable,
  dmSans.variable,
  jetbrainsMono.variable,
  poppins.variable,
  inter.variable,
  firaCode.variable,
  plusJakartaSans.variable,
  ibmPlexMono.variable,
].join(' ');

const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';

export const metadata: Metadata = {
  title: {
    default: 'Home | Tenet PG Management',
    template: '%s | Tenet PG Management',
  },
  description:
    'Safe, comfortable, and well-managed paying guest accommodations with transparent billing, real-time updates, and zero hassle. PG operations, billing, residents, visitors and community services.',
  keywords: [
    'PG accommodation',
    'paying guest',
    'hostel',
    'co-living',
    'PG management',
    'Tenet PG Management',
  ],
  authors: [{ name: 'Tenet PG Management' }],
  creator: 'Tenet PG Management',
  metadataBase: new URL(appUrl),
  openGraph: {
    type: 'website',
    locale: 'en_IN',
    url: appUrl,
    siteName: 'Tenet PG Management',
    title: 'Tenet PG Management',
    description:
      'Safe, comfortable, and well-managed paying guest accommodations with transparent billing and real-time updates.',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'Tenet PG Management',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Tenet PG Management',
    description:
      'Safe, comfortable, and well-managed paying guest accommodations with transparent billing and real-time updates.',
    images: ['/og-image.png'],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`h-full antialiased ${fontVariables}`}
      data-theme="clay"
      data-mode="light"
      suppressHydrationWarning
    >
      <head />
      <body className="flex min-h-full flex-col">
        <AppProviders>
          <ThemeProvider>
            <ServerWakeupOverlay />
            {children}
          </ThemeProvider>
        </AppProviders>
      </body>
    </html>
  );
}
