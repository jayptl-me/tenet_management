/** Minimal leave date shape accepted by `fromOf` and `toOf`. */
export interface LeaveDateRange {
  fromDate?: string | null;
  startDate?: string | null;
  toDate?: string | null;
  endDate?: string | null;
}

/** The first day of the leave window. */
export function fromOf(leave: LeaveDateRange): string {
  return leave.fromDate ?? leave.startDate ?? '';
}

/** The last day of the leave window. */
export function toOf(leave: LeaveDateRange): string {
  return leave.toDate ?? leave.endDate ?? '';
}

/**
 * The days of the window, counted the way the office counts them: the first
 * day and the last day are both inside the window (leaves.ts:17-26).
 */
export function inclusiveDays(from: string, to: string): number {
  const start = new Date(`${from}T00:00:00.000Z`);
  const end = new Date(`${to}T00:00:00.000Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) return 0;
  return Math.floor((end.getTime() - start.getTime()) / 86400000) + 1;
}
