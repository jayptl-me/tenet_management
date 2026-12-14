/** Split a comma-separated target ID string into trimmed, non-empty IDs. */
export function parseTargetIds(raw: string | undefined): string[] {
  return (raw ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}
