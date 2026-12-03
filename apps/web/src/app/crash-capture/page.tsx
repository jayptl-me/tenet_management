export const dynamic = 'force-dynamic';

export default function CrashCapturePage() {
  if (process.env.CRASH_CAPTURE === '1') {
    throw new Error('Crash capture verification route');
  }

  return (
    <main className="grid min-h-screen place-items-center px-6 text-(--color-text-primary)">
      <p className="max-w-md text-center text-sm text-(--color-text-secondary)">
        This verification route is inert unless the crash capture environment flag is set.
      </p>
    </main>
  );
}
