/** Money arithmetic in paise so rounded shares add back to the bill exactly. */
export function allocateExactShares(totalAmount: number, count: number): number[] {
  if (count <= 0) return [];
  const totalPaise = Math.round(totalAmount * 100);
  const base = Math.floor(totalPaise / count);
  const remainder = totalPaise - base * count;
  return Array.from({ length: count }, (_, index) => (base + (index < remainder ? 1 : 0)) / 100);
}

export function invoicePaymentType(input: {
  rentAmount?: number;
  electricityAmount?: number;
  otherCharges?: number;
}): 'rent' | 'electricity' | 'other' {
  if ((input.rentAmount ?? 0) > 0) return 'rent';
  if ((input.electricityAmount ?? 0) > 0) return 'electricity';
  return 'other';
}
