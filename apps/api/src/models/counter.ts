import { Schema, model, type Model } from 'mongoose';

export interface ICounterDocument {
  _id: string;
  seq: number;
}

const counterSchema = new Schema<ICounterDocument>({
  _id: { type: String, required: true },
  seq: { type: Number, default: 0 },
});

export const Counter: Model<ICounterDocument> = model<ICounterDocument>('Counter', counterSchema);

/**
 * Atomic increment — returns next sequence as padded invoice number.
 * Format: INV-YYYYMM-NNN
 */
export async function nextInvoiceNumber(month: string): Promise<string> {
  const yearMonth = month.replace('-', '');
  const counterId = `invoice-${yearMonth}`;

  const doc = await Counter.findByIdAndUpdate(
    counterId,
    { $inc: { seq: 1 } },
    { returnDocument: 'after', upsert: true },
  );

  if (!doc) {
    throw new Error('Failed to generate invoice number');
  }

  const seq = String(doc.seq).padStart(3, '0');
  return `INV-${yearMonth}-${seq}`;
}

/**
 * Atomic batch reservation — allocates `count` sequential invoice numbers
 * in a single Counter.findByIdAndUpdate round trip.
 * Format: INV-YYYYMM-NNN
 */
export async function reserveInvoiceNumbers(month: string, count: number): Promise<string[]> {
  if (count <= 0) return [];

  const yearMonth = month.replace('-', '');
  const counterId = `invoice-${yearMonth}`;

  const doc = await Counter.findByIdAndUpdate(
    counterId,
    { $inc: { seq: count } },
    { returnDocument: 'after', upsert: true },
  );

  if (!doc) {
    throw new Error('Failed to reserve invoice numbers');
  }

  const endSeq = doc.seq;
  const startSeq = endSeq - count + 1;
  const numbers: string[] = [];
  for (let seq = startSeq; seq <= endSeq; seq++) {
    numbers.push(`INV-${yearMonth}-${String(seq).padStart(3, '0')}`);
  }
  return numbers;
}
