export type IPaymentStatus = 'pending' | 'pending_verification' | 'paid' | 'overdue' | 'cancelled';

export type IPaymentType = 'rent' | 'electricity' | 'deposit' | 'laundry' | 'other';

export type IPaymentMethod = 'upi' | 'cash' | 'bank_transfer' | 'other';

export interface IPayment {
  id: string;
  tenantId: string;
  invoiceId: string;
  amount: number;
  type: IPaymentType;
  method: IPaymentMethod;
  status: IPaymentStatus;
  month: string;
  dueDate: string;
  paidAt: string | null;
  utrNumber?: string;
  verifiedBy?: string;
  screenshotUrl?: string;
  notes?: string;
  /**
   * Key that makes the write idempotent: the server returns the payment that
   * already carries this key instead of recording the cash twice.
   */
  idempotencyKey?: string;
  createdAt: string;
}

/** Admin offline payment body — POST /payments/offline */
export interface IOfflinePaymentCreate {
  tenantId: string;
  invoiceId: string;
  /**
   * Rupees and paise: at most two decimal places. A third decimal is refused
   * as 400 VALIDATION_ERROR ("Amount can have at most two decimal places"), a
   * refusal this schema introduces.
   */
  amount: number;
  method: 'cash' | 'bank_transfer' | 'other' | 'upi';
  type?: IPaymentType;
  paidAt: string;
  notes?: string;
  /**
   * The balance the operator was shown when they typed the amount. Optional.
   * Omitting it does NOT restore the old answer: a settled ledger, an invoice
   * already marked paid and a lagging status re-sync answer 409
   * PAYMENT_BALANCE_CONFLICT for every client. This field adds one more 409
   * cause: when the office's balance is lower than this shown balance, the
   * collection is told to reload instead of being blamed for the amount. When
   * it is absent or agrees, an amount above a stable balance is a genuine
   * overpay (400 AMOUNT_EXCEEDS_BALANCE).
   */
  expectedBalance?: number;
  /**
   * Optional idempotency key. The server also accepts it as the
   * `Idempotency-Key` header; with the same key twice, the second call returns
   * the payment that already exists instead of recording the cash again.
   */
  idempotencyKey?: string;
}

export interface IPaymentUpdate {
  amount?: number;
  method?: IPaymentMethod;
  type?: IPaymentType;
  status?: IPaymentStatus;
  notes?: string;
}

export interface IPaymentQrResponse {
  qrDataUrl: string;
  upiDeepLink: string;
  amount: number;
  upiId: string;
  payeeName: string;
  invoiceNumber: string;
  transactionRef: string;
}

export interface IPaymentUtrSubmit {
  invoiceId: string;
  utrNumber: string;
}

/** Populated list row shape returned by GET /payments */
export interface IPaymentListItem extends Omit<IPayment, 'tenantId' | 'invoiceId'> {
  tenantId:
    | {
        id?: string;
        _id?: string;
        userId?: { name?: string; email?: string; phone?: string };
        roomId?: { roomNumber?: string; floorId?: string };
      }
    | string;
  invoiceId:
    | {
        id?: string;
        _id?: string;
        invoiceNumber?: string;
        month?: string;
        totalAmount?: number;
        status?: string;
      }
    | string;
}
