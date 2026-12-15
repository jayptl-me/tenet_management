/**
 * Payment serializer internals (A4, L-91): idempotency keys, void reasons
 * and verifying-staff ids are office bookkeeping — they never ride
 * tenant/guardian payment payloads. Admin surfaces keep them (web admin
 * payments list reads voidReason). Shared by payments.ts and invoices.ts
 * (embedded payment rows) so the strip rule lives in exactly one place.
 */
export function stripPaymentInternals(
  role: string | undefined,
  doc: Record<string, unknown>,
): void {
  if (role === 'admin') return;
  delete doc.idempotencyKey;
  delete doc.voidReason;
  delete doc.verifiedBy;
}
