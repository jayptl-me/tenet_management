'use client';

import { formatCurrency, getActiveCurrencySymbol } from '@/lib/format';
import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Wallet, Smartphone, Landmark, CircleDollarSign } from 'lucide-react';
import { toast } from '@/components/ui/Toast';
import { api } from '@/lib/api';
import { parseApiError } from '@/lib/errorParser';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { DateTimePicker } from '@/components/ui/DateTimePicker';
import { Textarea } from '@/components/ui/Textarea';
import { surfaceNestedClass } from '@/lib/field-styles';
import { amountInputValue, decideConflictAmount } from '@/lib/conflict-amount';
import type { PaymentReceiptSource } from '@/components/admin/ReceiptDocument';
import { clsx } from 'clsx';

export interface RecordPaymentTarget {
  tenantId: string;
  tenantName?: string;
  roomNumber?: string;
  invoiceId: string;
  invoiceNumber?: string;
  month?: string;
  totalAmount?: number;
  /**
   * Server-computed amount still due. Left undefined when the office did not
   * report one: an absent balance is NOT a zero balance and must never be
   * read as one.
   */
  balance?: number;
}

export interface RecordPaymentModalProps {
  target: RecordPaymentTarget | null;
  isOpen: boolean;
  onClose: () => void;
  /**
   * Called after the office accepted the payment. The receipt is the office
   * artifact (`GET /payments/:id/receipt`); `null` means the write succeeded
   * but the receipt could not be loaded.
   */
  onSuccess?: (receipt: PaymentReceiptSource | null) => void;
}

const METHODS = [
  { value: 'cash', label: 'Cash', icon: Wallet },
  { value: 'upi', label: 'UPI', icon: Smartphone },
  { value: 'bank_transfer', label: 'Bank Transfer', icon: Landmark },
  { value: 'other', label: 'Other', icon: CircleDollarSign },
] as const;

/**
 * The cache keys the money surfaces use. They mirror the pages that own them
 * (`app/(admin)/invoices/[id]` and `app/(admin)/payments/new`) so a refusal
 * here re-reads the same entries that page renders; no new data layer.
 */
const INVOICES_PREFIX = ['invoices'] as const;
const PAYMENTS_SUMMARY_PREFIX = ['payments', 'summary'] as const;
const TENANT_DUES_KEY = (tenantId: string) => ['tenants', tenantId, 'dues'] as const;

function fmtMoney(n: number | null | undefined): string {
  if (n == null) return formatCurrency(0);
  return `${formatCurrency(n)}`;
}

function decimalInputValue(raw: string): string {
  const cleaned = raw.replace(/[^\d.]/g, '');
  const [whole = '', ...fractionParts] = cleaned.split('.');
  if (fractionParts.length === 0) return whole;
  return `${whole}.${fractionParts.join('').slice(0, 2)}`;
}

function nowLocalDatetime(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * The amount the form starts with: the office balance, and nothing else.
 * A missing balance starts at 0 (nothing entered yet), never at a number
 * the client made up.
 */
function initialAmount(target: RecordPaymentTarget | null): number {
  if (!target) return 0;
  return typeof target.balance === 'number' && target.balance > 0 ? target.balance : 0;
}

export function RecordPaymentModal({
  target,
  isOpen,
  onClose,
  onSuccess,
}: RecordPaymentModalProps) {
  const [amountInput, setAmountInput] = useState(() => amountInputValue(initialAmount(target)));
  const [method, setMethod] = useState<'cash' | 'upi' | 'bank_transfer' | 'other'>('cash');
  const [paidAt, setPaidAt] = useState(nowLocalDatetime());
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [prevTarget, setPrevTarget] = useState(target);
  // The write in flight. The ref holds the guard so it takes effect before the
  // next render (the same payment must never be sent twice); the state flag is
  // what the button reads, because a ref must not be read during render.
  const inFlight = useRef(false);
  const [submitLocked, setSubmitLocked] = useState(false);
  // Keep the operator-entered decimal as text so typing is not coerced or
  // reformatted mid-keystroke. The submit path parses this same value.
  // never a stale copy of it.
  const amountFieldRef = useRef<HTMLInputElement | null>(null);
  // One idempotency key per intended write. A retry of the same payment replays
  // the payment the office already has instead of recording the cash twice; a
  // new payment gets a new key.
  const idempotencyKey = useRef<string | null>(null);

  // The balance the office reported for this invoice. `null` means the office
  // did not send one, so the client never derives it.
  const reportedBalance = typeof target?.balance === 'number' ? target.balance : null;
  // A refusal because the invoice already has money against it means the
  // balance this form opened with is stale. After the re-read below this holds
  // the office's fresh number, and `undefined` means no conflict has happened
  // yet (so `reportedBalance` stands). `null` means the re-read could not get
  // one: the client then blocks nothing, exactly as for an unreported balance.
  const [conflictBalance, setConflictBalance] = useState<number | null | undefined>(undefined);
  const balance = conflictBalance !== undefined ? conflictBalance : reportedBalance;
  const queryClient = useQueryClient();

  // Reset the form when a new invoice is targeted (render-time adjustment
  // instead of an effect).
  if (prevTarget !== target) {
    setPrevTarget(target);
    setConflictBalance(undefined);
    if (target) {
      setAmountInput(amountInputValue(initialAmount(target)));
      setMethod('cash');
      setPaidAt(nowLocalDatetime());
      setNotes('');
      setError('');
    }
  }

  const amount = Number(amountInput) || 0;
  const isOverpay = balance != null && amount > balance + 0.001;

  const quickAmounts =
    balance != null && balance > 0
      ? [
          { label: 'Full balance', value: balance },
          { label: '50%', value: Math.round((balance / 2) * 100) / 100 },
          { label: formatCurrency(1000), value: 1000 },
          { label: formatCurrency(5000), value: 5000 },
        ].filter((q) => q.value > 0 && q.value <= balance)
      : [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target) return;
    // The same write must never be sent twice.
    if (inFlight.current) return;
    // The number the operator entered, read from the field itself.
    const entered = amountFieldRef.current ? Number(amountFieldRef.current.value) : amount;
    const collected = Number.isFinite(entered) ? entered : 0;
    if (collected <= 0) {
      setError('Enter the amount that was collected.');
      return;
    }
    // The office rejects overpayment (AMOUNT_EXCEEDS_BALANCE), so do not offer
    // a write that is guaranteed to fail. Only a REPORTED balance can make an
    // amount too large: a missing balance is never read as 0 and never
    // blocks the write.
    if (balance != null && collected > balance + 0.001) {
      setError(
        `The office reports a balance of ${fmtMoney(balance)} for this invoice, so ${fmtMoney(collected)} would be rejected. Record ${fmtMoney(balance)} or less.`,
      );
      return;
    }

    inFlight.current = true;
    setSubmitLocked(true);
    setIsSubmitting(true);
    setError('');

    try {
      const d = new Date(paidAt);
      const paidAtIso = Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();

      if (idempotencyKey.current === null) {
        idempotencyKey.current = crypto.randomUUID();
      }
      const res = await api
        .post('payments/offline', {
          json: {
            tenantId: target.tenantId,
            invoiceId: target.invoiceId,
            amount: collected,
            method,
            paidAt: paidAtIso,
            notes: notes.trim() || undefined,
            // The balance this sheet is showing. If a colleague's collection
            // lands while it is open, the office compares this to its own
            // number and answers "reload" instead of blaming the amount.
            expectedBalance: balance ?? undefined,
          },
          headers: { 'Idempotency-Key': idempotencyKey.current },
        })
        .json<{ success: boolean; data?: { id?: string; _id?: string } }>();

      // The payment exists because the office wrote it. The caller re-reads
      // the invoice; the client does not assert a local success.
      // The payment model replaces _id with id in its JSON transform
      // (apps/api/src/models/payment.ts:101-104), so read id first.
      const createdId = res.data?.id ?? res.data?._id;
      // The payment exists now: a later payment gets its own key.
      idempotencyKey.current = null;
      if (!createdId) {
        onSuccess?.(null);
        onClose();
        return;
      }

      // The receipt is the office's artifact, fetched from the office.
      try {
        const receiptRes = await api
          .get(`payments/${createdId}/receipt`)
          .json<{ success: boolean; data: PaymentReceiptSource }>();
        onSuccess?.(receiptRes.data);
      } catch (err) {
        toast.error(
          `Payment recorded. The receipt could not be loaded: ${(await parseApiError(err)).message}`,
        );
        onSuccess?.(null);
      }
      onClose();
    } catch (err) {
      const parsed = await parseApiError(err);
      if (parsed.code === 'PAYMENT_BALANCE_CONFLICT') {
        // The idempotency key is NOT released here: no write happened on a
        // 409, so the key was never consumed and reusing it is safe (the
        // full-page form only nulls it after success).
        // Another collection landed: the balance this form opened with is
        // stale, so the sheet re-reads the money BEFORE it shows the answer -
        // otherwise the operator retries the identical amount into the
        // identical refusal with a resident standing at the desk. Because the
        // reload has already happened by the time the message is written, no
        // message below asks the operator to reload.
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: INVOICES_PREFIX }),
          queryClient.invalidateQueries({ queryKey: PAYMENTS_SUMMARY_PREFIX }),
          queryClient.invalidateQueries({ queryKey: TENANT_DUES_KEY(target.tenantId) }),
        ]);
        let freshBalance: number | null = null;
        try {
          const fresh = await api
            .get(`invoices/${target.invoiceId}`)
            .json<{ success: boolean; data?: { balance?: number; status?: string } }>();
          freshBalance = typeof fresh.data?.balance === 'number' ? fresh.data.balance : null;
        } catch {
          // The re-read failed, so what is on screen was NOT refreshed: the
          // office's own reload instruction still stands.
        }
        const outcome = decideConflictAmount(collected, freshBalance);
        if (outcome.kind === 'settled') {
          // Nothing left to collect: the sheet has no job. Close it so the page
          // behind shows the settled invoice instead of an unusable form.
          onClose();
          toast.error(
            'The office now reports nothing due on this invoice, so there is nothing left to collect.',
          );
          return;
        }
        if (outcome.kind === 'unknown') {
          setError(parsed.message);
          return;
        }
        setConflictBalance(freshBalance);
        if (outcome.kind === 'reduce') {
          // The typed amount no longer fits. Say that it was reduced: a money
          // form must never quietly submit a different number.
          setAmountInput(outcome.amount);
          setError(
            `Another collection was recorded while this form was open. The office now reports ${fmtMoney(freshBalance)} still due, so the amount was reduced to that.`,
          );
          return;
        }
        // The typed amount still fits the office's balance: it stays exactly
        // as the operator entered it.
        setError(
          `Another collection was recorded while this form was open. The office now reports ${fmtMoney(freshBalance)} still due; the ${fmtMoney(collected)} entered still fits.`,
        );
        return;
      }
      setError(parsed.message);
    } finally {
      inFlight.current = false;
      setSubmitLocked(false);
      setIsSubmitting(false);
    }
  };

  if (!isOpen || !target) return null;

  return (
    <Modal
      open={isOpen}
      onClose={isSubmitting ? () => {} : onClose}
      title="Record Payment"
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-[var(--radius-md)] border border-(--color-danger-300) bg-(--color-danger-50) p-3 text-xs font-semibold text-(--color-danger-800)">
            {error}
          </div>
        )}

        {/* Invoice context card */}
        <div className={clsx(surfaceNestedClass, 'space-y-2 rounded-[var(--radius-lg)] p-4')}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-display text-sm font-bold text-(--color-text-primary)">
                {target.tenantName ?? 'Tenant'}
              </p>
              <p className="text-xs text-(--color-text-muted)">
                {target.roomNumber ? `Room ${target.roomNumber}` : ''}
                {target.invoiceNumber ? ` · ${target.invoiceNumber}` : ''}
                {target.month ? ` (${target.month})` : ''}
              </p>
            </div>
            <div className="text-right">
              <p className="text-11 font-bold tracking-wider text-(--color-text-muted) uppercase">
                Balance Due
              </p>
              <p
                className={clsx(
                  'font-display text-base font-bold tabular-nums',
                  balance == null || balance === 0
                    ? 'text-(--color-text-primary)'
                    : 'text-(--color-danger-700)',
                )}
              >
                {balance != null ? fmtMoney(balance) : 'Not reported'}
              </p>
              {balance == null ? (
                <p className="text-11 leading-snug font-medium text-(--color-text-muted)">
                  The office did not report a balance for this invoice. The amount that is accepted
                  is decided by the office when the payment is saved.
                </p>
              ) : balance === 0 ? (
                <p className="text-11 leading-snug font-medium text-(--color-text-muted)">
                  The office reports nothing due on this invoice.
                </p>
              ) : null}
            </div>
          </div>
        </div>

        {/* Payment method selector */}
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-(--color-text-secondary)">
            Payment Method
          </label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {METHODS.map((m) => {
              const Icon = m.icon;
              const isSelected = method === m.value;
              return (
                <button
                  key={m.value}
                  type="button"
                  onClick={() => setMethod(m.value)}
                  className={clsx(
                    'flex flex-col items-center gap-1.5 rounded-[var(--radius-lg)] border p-2.5 text-center transition-all',
                    isSelected
                      ? 'border-(--color-brand-600) bg-(--color-brand-50) text-(--color-brand-900)'
                      : 'border-(--border-color) bg-(--color-card-bg) text-(--color-text-secondary) hover:bg-(--color-field-bg)',
                  )}
                >
                  <Icon
                    className={clsx(
                      'h-4 w-4',
                      isSelected ? 'text-(--color-brand-600)' : 'text-(--color-text-muted)',
                    )}
                  />
                  <span className="text-xs font-semibold">{m.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Amount input & quick chips */}
        <div>
          <label
            htmlFor="modal-payment-amount"
            className="mb-1 block text-xs font-semibold text-(--color-text-secondary)"
          >
            Amount ({getActiveCurrencySymbol()})
          </label>
          <Input
            id="modal-payment-amount"
            ref={amountFieldRef}
            type="text"
            inputMode="decimal"
            step="0.01"
            min="0.01"
            value={amountInput}
            onChange={(e) => setAmountInput(decimalInputValue(e.target.value))}
            placeholder="0.00"
            aria-invalid={isOverpay ? true : undefined}
            aria-describedby={isOverpay ? 'modal-payment-overpay-error' : undefined}
            required
          />

          {quickAmounts.length > 0 && (
            <div className="mt-2 grid grid-cols-2 gap-2">
              {quickAmounts.map((q) => (
                <button
                  key={q.label}
                  type="button"
                  onClick={() => setAmountInput(amountInputValue(q.value))}
                  className={clsx(
                    'min-h-9 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors',
                    amount === q.value
                      ? 'border-(--color-brand-500) bg-(--color-brand-100) text-(--color-brand-900)'
                      : 'border-(--border-color) bg-(--color-card-bg) text-(--color-text-secondary) hover:bg-(--color-field-bg)',
                  )}
                >
                  {q.label} ({fmtMoney(q.value)})
                </button>
              ))}
            </div>
          )}

          {isOverpay && balance != null && (
            <p
              id="modal-payment-overpay-error"
              role="alert"
              className="text-11 mt-1 font-semibold text-(--color-danger-700)"
            >
              The office reports a balance of {fmtMoney(balance)} for this invoice, so an amount
              above that would be rejected. Record {fmtMoney(balance)} or less.
            </p>
          )}
        </div>

        {/* Payment date */}
        <div>
          <label
            htmlFor="modal-payment-date-trigger"
            className="mb-1 block text-xs font-semibold text-(--color-text-secondary)"
          >
            Payment Date & Time
          </label>
          <DateTimePicker
            id="modal-payment-date"
            aria-label="Payment Date & Time"
            value={paidAt}
            onChange={setPaidAt}
            required
          />
        </div>

        {/* Notes */}
        <div>
          <label
            htmlFor="modal-payment-notes"
            className="mb-1 block text-xs font-semibold text-(--color-text-secondary)"
          >
            Notes (optional)
          </label>
          <Textarea
            id="modal-payment-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Cheque number, counter remark, or offline receipt reference..."
          />
        </div>

        {/* Actions */}
        <div className="flex justify-end gap-2 border-t border-(--border-color) pt-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={isSubmitting || submitLocked || isOverpay}
          >
            {isSubmitting ? 'Recording...' : `Record ${fmtMoney(amount)}`}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
