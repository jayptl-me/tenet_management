export function archiveReasonQuery(reason?: string): string {
  const trimmed = reason?.trim();
  return trimmed ? `?reason=${encodeURIComponent(trimmed)}` : '';
}
