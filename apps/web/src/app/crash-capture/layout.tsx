import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Crash Capture',
};

export default function CrashCaptureLayout({ children }: { children: React.ReactNode }) {
  return children;
}
