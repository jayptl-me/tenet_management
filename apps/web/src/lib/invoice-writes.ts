export function invoiceWriteBlocked(total: number): boolean {
  return !Number.isFinite(total) || total <= 0;
}
