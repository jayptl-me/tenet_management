import { notFound } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default function CrashCapturePage() {
  if (process.env.CRASH_CAPTURE !== '1') notFound();
  throw new Error('Crash capture verification route');
}
