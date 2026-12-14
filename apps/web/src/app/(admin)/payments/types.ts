export interface InvoiceMoney {
  _id: string;
  invoiceNumber?: string;
  month?: string;
  status?: string;
  totalAmount?: number;
  /** The settled sum of the paid rows. */
  paidAmount?: number;
  /** The amount still due; null when the office did not report one. */
  balance?: number | null;
}
