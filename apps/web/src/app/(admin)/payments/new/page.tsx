'use client';

import { useState, useEffect, useMemo, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import { useForm, useWatch, Controller } from 'react-hook-form';
import { zodResolver } from '@/lib/zodResolver';
import { z } from 'zod';
import {
  UserRound,
  ReceiptText,
  Banknote,
  Wallet,
  Landmark,
  Smartphone,
  CircleDollarSign,
  Info,
  ArrowRight,
  Home,
  FilePlus2,
} from 'lucide-react';
import { api } from '@/lib/api';
import { formatCurrency, formatMonthLabel, getActiveCurrencySymbol } from '@/lib/format';
import { parseApiError } from '@/lib/errorParser';
import { useApiQuery } from '@/hooks/useApiQuery';
import { Input } from '@/components/ui/Input';
import { DateTimePicker } from '@/components/ui/DateTimePicker';
import { Textarea } from '@/components/ui/Textarea';
import { Button } from '@/components/ui/Button';
import { ResourceSelect } from '@/components/ui/ResourceSelect';
import { FormPage } from '@/components/ui/FormPage';
import { FormCard } from '@/components/ui/FormCard';
import { FormActions } from '@/components/ui/FormActions';
import { FormSection, FormGrid, FormFullWidth } from '@/components/ui/FormSection';
import { StatusBadge, statusToVariant } from '@/components/ui/StatusBadge';
import { surfaceCardClass, surfaceNestedClass } from '@/lib/field-styles';
import { tenantLabel, tenantSublabel } from '@/lib/resource-select-presets';
import { clsx } from 'clsx';

const schema = z.object({
  tenantId: z.string().min(1, 'Tenant is required'),
  invoiceId: z.string().min(1, 'Invoice is required'),
  amount: z.coerce.number().min(0.01, 'Amount must be greater than 0'),
  method: z.enum(['cash', 'bank_transfer', 'other', 'upi']),
  paidAt: z.string().min(1, 'Paid at is required'),
  notes: z.string().max(500, 'Notes cannot exceed 500 characters').optional(),
});

type FormData = z.infer<typeof schema>;

const METHODS = [
  { value: 'cash', label: 'Cash', icon: Wallet, hint: 'Counter collection' },
  { value: 'upi', label: 'UPI', icon: Smartphone, hint: 'UPI / QR payment' },
  { value: 'bank_transfer', label: 'Bank Transfer', icon: Landmark, hint: 'NEFT / IMPS / RTGS' },
  { value: 'other', label: 'Other', icon: CircleDollarSign, hint: 'Cheque, etc.' },
] as const;

interface InvoiceOption {
  _id: string;
  invoiceNumber: string;
  month: string;
  totalAmount: number;
  status: string;
  /** Server-computed amount still due (GET /invoices). null when not reported. */
  balance?: number | null;
  /** Server-computed settled sum (GET /invoices). */
  paidAmount?: number;
  rentAmount?: number;
  electricityAmount?: number;
  otherCharges?: number;
}

/** Money fields of a single invoice, as the office computes them. */
interface InvoiceMoneyData {
  _id: string;
  totalAmount: number;
  paidAmount?: number;
  /** Server-computed amount still due. null when the office did not report one. */
  balance?: number | null;
  status?: string;
}

interface TenantProfile {
  _id: string;
  user?: { name: string; email?: string; phone?: string };
  room?: { _id?: string; roomNumber: string; floor?: { label?: string; floorNumber?: number } };
  bedId: string;
  monthlyRent: number;
  depositPaid: number;
  moveInDate?: string;
  isActive: boolean;
}

interface TenantDuesData {
  totalDue: number;
  unknownBalanceInvoices?: number;
  depositHeld: number;
  unpaidInvoices?: Array<{
    _id: string;
    invoiceNumber: string;
    totalAmount: number;
    remaining?: number;
  }>;
}

/**
 * The balance of an invoice, read from the office and nowhere else.
 *
 * Order of truth: the invoice detail (`GET /invoices/:id`, read when the
 * invoice is picked), the invoice list row (`GET /invoices`), then the tenant
 * dues summary (`GET /tenants/:id/dues`). The client never subtracts a paid
 * amount from a total, because that subtraction is exactly what used to lie:
 * the API computes the balance from the payment rows, not from the invoice
 * total.
 */
function resolveServerBalance(
  invoice: { _id: string; balance?: number | null } | null | undefined,
  detail: { balance?: number | null } | null | undefined,
  duesRemaining: Map<string, number>,
): number | null {
  if (!invoice) return null;
  if (detail && typeof detail.balance === 'number') return detail.balance;
  if (typeof invoice.balance === 'number') return invoice.balance;
  const fromDues = duesRemaining.get(invoice._id);
  return typeof fromDues === 'number' ? fromDues : null;
}

function toIsoFromLocal(datetimeLocal: string): string {
  const d = new Date(datetimeLocal);
  if (Number.isNaN(d.getTime())) return new Date().toISOString();
  return d.toISOString();
}

/**
 * Whether the amount field holds a number the operator entered.
 *
 * `applied` is the amount the form last filled from the office balance. A
 * field that holds something else carries the operator's own number, and no
 * server read may replace it.
 */
function operatorEnteredAmount(field: HTMLInputElement | null, applied: number | null): boolean {
  if (!field) return false;
  const typed = Number(field.value);
  if (!Number.isFinite(typed) || typed === 0) return false;
  return applied == null || typed !== applied;
}

function nowLocalDatetime(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const TENANT_KEY = (tenantId: string) => ['tenants', tenantId] as const;

const TENANT_DUES_KEY = (tenantId: string) => ['tenants', tenantId, 'dues'] as const;

const PAYABLE_INVOICES_KEY = (tenantId: string) => ['invoices', 'payable', tenantId] as const;

/** The money of one invoice, read from the office (GET /invoices/:id). */
const INVOICE_MONEY_KEY = (invoiceId: string) => ['invoices', invoiceId, 'money'] as const;

const INVOICES_PREFIX = ['invoices'] as const;

const PAYMENTS_PREFIX = ['payments'] as const;

function NewPaymentForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const prefillTenantId = searchParams.get('tenantId') ?? '';
  const prefillInvoiceId = searchParams.get('invoiceId') ?? '';

  const [submitError, setSubmitError] = useState('');
  // Bumped when the operator re-picks an invoice, so the amount is read from
  // the office again instead of keeping a stale balance.
  const [prefillNonce, setPrefillNonce] = useState(0);

  // Skip clearing invoiceId on the first tenant-driven load when deep-linking with prefs.
  const skipInvoiceClearOnce = useRef(Boolean(prefillTenantId));
  const invoicePrefillApplied = useRef(false);
  // The amount the operator entered, per invoice. A balance belongs to one
  // invoice, so the amount follows the invoice the operator picked, and a
  // server read can never overwrite a value the operator typed.
  const typedAmounts = useRef<Map<string, number>>(new Map());
  // The invoice whose amount was filled from the office balance. Cleared when
  // the selection changes, so a re-pick re-reads the office balance.
  const prefilledFor = useRef<string | null>(null);
  // The amount the form last applied from the office balance.
  const appliedAmount = useRef<number | null>(null);
  // The amount field itself. The shared Input component does not forward
  // onChange, so the field is the only place the number the operator typed
  // is visible before the field is left.
  const amountFieldRef = useRef<HTMLInputElement | null>(null);
  // The invoice the form points at, so the operator's number can be carried
  // over to the invoice it belongs to.
  const selectedInvoiceId = useRef<string | null>(null);
  // The write in flight. A ref, so the guard holds before the next render:
  // the same payment must never be sent twice.
  // The write in flight. The ref holds the guard so it takes effect before the next
  // render (the same payment must never be sent twice); the state flag is what
  // the button reads, because a ref must not be read during render.
  const submitInFlight = useRef(false);
  // One key per intended write; released once the payment exists.
  const idempotencyKey = useRef<string | null>(null);
  const [submitLocked, setSubmitLocked] = useState(false);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      tenantId: prefillTenantId,
      invoiceId: '',
      amount: 0,
      method: 'cash',
      paidAt: nowLocalDatetime(),
      notes: '',
    },
  });

  const tenantId = useWatch({ control, name: 'tenantId' });
  const invoiceId = useWatch({ control, name: 'invoiceId' });
  const amount = useWatch({ control, name: 'amount' });
  const method = useWatch({ control, name: 'method' });
  const paidAt = useWatch({ control, name: 'paidAt' }) ?? '';

  // The amount field, kept as an object so the operator's own onChange can be
  // tracked next to the form's.
  const amountField = register('amount');

  // Tenant profile & dues for the smart overview.
  const { data: tenantProfile = null, isFetching: tenantLoading } = useApiQuery<TenantProfile>(
    TENANT_KEY(tenantId),
    `tenants/${tenantId}`,
    { enabled: Boolean(tenantId) },
  );
  const { data: tenantDues = null } = useApiQuery<TenantDuesData>(
    TENANT_DUES_KEY(tenantId),
    `tenants/${tenantId}/dues`,
    { enabled: Boolean(tenantId) },
  );

  // Payable invoices for the selected tenant.
  const { data: payableInvoices, isFetching: invoicesLoading } = useApiQuery<InvoiceOption[]>(
    PAYABLE_INVOICES_KEY(tenantId),
    `invoices?tenantId=${tenantId}&limit=50&sort=month&order=desc`,
    { enabled: Boolean(tenantId) },
  );
  const invoices = useMemo(
    () =>
      (payableInvoices ?? []).filter((inv) => ['sent', 'partial', 'overdue'].includes(inv.status)),
    [payableInvoices],
  );

  // Invoice chosen in the form, resolved from the payable list.
  const selectedInvoice = invoices.find((inv) => inv._id === invoiceId) ?? null;

  // Server-computed remaining amount per invoice (GET /tenants/:id/dues).
  const duesRemaining = useMemo(() => {
    const map = new Map<string, number>();
    for (const inv of tenantDues?.unpaidInvoices ?? []) {
      if (typeof inv.remaining === 'number') map.set(inv._id, inv.remaining);
    }
    return map;
  }, [tenantDues]);

  // Server-computed money fields of the chosen invoice (GET /invoices/:id).
  const { data: selectedInvoiceMoney = null, isPending: invoiceMoneyPending } =
    useApiQuery<InvoiceMoneyData>(INVOICE_MONEY_KEY(invoiceId), `invoices/${invoiceId}`, {
      enabled: Boolean(invoiceId),
    });

  // The balance of the chosen invoice, straight from the office.
  const balance = resolveServerBalance(selectedInvoice, selectedInvoiceMoney, duesRemaining);
  const paidAmount = selectedInvoiceMoney?.paidAmount ?? selectedInvoice?.paidAmount;

  // Clear the invoice choice whenever the tenant changes.
  useEffect(() => {
    if (skipInvoiceClearOnce.current) {
      skipInvoiceClearOnce.current = false;
    } else {
      setValue('invoiceId', '');
    }
  }, [tenantId, setValue]);

  // Apply optional invoiceId prefill once payable invoices are loaded.
  useEffect(() => {
    if (invoicePrefillApplied.current || !prefillInvoiceId || invoicesLoading) return;
    if (!tenantId || (prefillTenantId && tenantId !== prefillTenantId)) return;
    if (invoices.some((inv) => inv._id === prefillInvoiceId)) {
      setValue('invoiceId', prefillInvoiceId);
      invoicePrefillApplied.current = true;
    } else if (tenantId) {
      // Loaded and invoice not payable / missing - do not retry forever.
      invoicePrefillApplied.current = true;
    }
  }, [invoices, invoicesLoading, prefillInvoiceId, prefillTenantId, tenantId, setValue]);

  // A balance belongs to one invoice. When the selection changes, the previous
  // invoice's amount is dropped and the office balance is read again.
  useEffect(() => {
    // Carry the operator's own number over to the invoice it belongs to. A
    // number the form filled from the office is not the operator's number.
    const el = amountFieldRef.current;
    const previous = selectedInvoiceId.current;
    if (el && previous && previous !== invoiceId) {
      const typed = Number(el.value);
      const applied = appliedAmount.current;
      if (Number.isFinite(typed) && typed !== 0 && (applied == null || typed !== applied)) {
        typedAmounts.current.set(previous, typed);
      }
    }
    selectedInvoiceId.current = invoiceId;
    // A re-pick re-reads the office balance.
    prefilledFor.current = null;
    appliedAmount.current = null;
    setValue('amount', invoiceId ? (typedAmounts.current.get(invoiceId) ?? 0) : 0);
  }, [invoiceId, setValue]);

  // Set the collected amount to the office balance once the office reported
  // one. The amount is never derived from the invoice total on the client.
  //
  // Two rules keep the operator in control: the amount is filled once per
  // selection, and a value the operator typed is never overwritten - not by a
  // late server response, not by a refetch.
  useEffect(() => {
    if (!invoiceId) return;
    // Wait for the office read of the picked invoice before filling anything.
    if (invoiceMoneyPending) return;
    if (balance == null) return;
    // The operator owns this amount: a late response must not touch it.
    if (typedAmounts.current.has(invoiceId)) return;
    if (operatorEnteredAmount(amountFieldRef.current, appliedAmount.current)) return;
    if (prefilledFor.current === invoiceId) return;
    prefilledFor.current = invoiceId;
    const next = balance > 0 ? balance : 0;
    appliedAmount.current = next;
    setValue('amount', next);
  }, [invoiceId, balance, invoiceMoneyPending, prefillNonce, setValue]);

  // The amount the operator is entering, tracked per invoice.
  const applyOperatorAmount = (value: number) => {
    if (invoiceId) typedAmounts.current.set(invoiceId, value);
    setValue('amount', value, { shouldValidate: true });
  };

  const overpay = balance != null && (Number(amount) || 0) > balance + 0.001;
  const remainingAfter = balance != null ? Math.max(0, balance - (Number(amount) || 0)) : null;

  const quickAmounts =
    balance != null && balance > 0
      ? [
          { label: 'Full balance', value: balance },
          { label: '50%', value: Math.round((balance / 2) * 100) / 100 },
          { label: formatCurrency(1000), value: 1000 },
          { label: formatCurrency(5000), value: 5000 },
        ].filter((q) => q.value > 0 && q.value <= balance)
      : [];

  const onSubmit = async (data: FormData) => {
    // The same write must never be sent twice.
    if (submitInFlight.current) return;
    submitInFlight.current = true;
    setSubmitLocked(true);
    setSubmitError('');
    try {
      // Re-read the invoice from the office before the write. The rail's
      // balance can be stale when a transfer landed while this form was open,
      // and the office refuses an amount above the real balance - so the
      // operator is told the fresh number instead of a refused write.
      await queryClient.invalidateQueries({ queryKey: INVOICE_MONEY_KEY(data.invoiceId) });
      const freshMoney = queryClient.getQueryData<InvoiceMoneyData>(
        INVOICE_MONEY_KEY(data.invoiceId),
      );
      const freshBalance = typeof freshMoney?.balance === 'number' ? freshMoney.balance : null;
      if (freshBalance != null && data.amount > freshBalance + 0.001) {
        setSubmitError(
          `The office now reports ${formatCurrency(freshBalance)} due on this invoice, so ${formatCurrency(data.amount)} would be refused. Record ${formatCurrency(freshBalance)} or less.`,
        );
        return;
      }

      // One idempotency key per intended write: a retry of the same payment
      // replays the payment the office already has instead of recording the
      // cash twice.
      if (idempotencyKey.current === null) {
        idempotencyKey.current = crypto.randomUUID();
      }
      const res = await api
        .post('payments/offline', {
          json: {
            tenantId: data.tenantId,
            invoiceId: data.invoiceId,
            amount: data.amount,
            method: data.method,
            paidAt: toIsoFromLocal(data.paidAt),
            notes: data.notes || undefined,
            // The balance this form is showing. A stale number is how the
            // office tells a promise made against an old balance from a
            // genuinely wrong amount.
            expectedBalance: balance ?? undefined,
          },
          headers: { 'Idempotency-Key': idempotencyKey.current },
        })
        .json<{ success: boolean; data?: { id?: string; _id?: string } }>();
      // The write changed the invoice balance and the dues summary: let the
      // server state be re-read instead of trusting a local recalculation.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: INVOICES_PREFIX }),
        queryClient.invalidateQueries({ queryKey: PAYMENTS_PREFIX }),
        queryClient.invalidateQueries({ queryKey: TENANT_DUES_KEY(data.tenantId) }),
      ]);
      // The payment model replaces _id with id in its JSON transform
      // (apps/api/src/models/payment.ts:101-104), so read id first.
      const createdId = res.data?.id ?? res.data?._id;
      // The payment exists now: the next payment gets its own key.
      idempotencyKey.current = null;
      router.push(createdId ? `/payments/${createdId}` : '/payments');
    } catch (err) {
      const parsed = await parseApiError(err);
      if (parsed.code === 'PAYMENT_BALANCE_CONFLICT') {
        // Another collection landed while this form was open. The rail, the
        // payments summary and the resident's dues must show the office's
        // numbers before the operator retries; the pre-write re-read above then
        // uses them. (`['payments']` covers the summary key `['payments',
        // 'summary']`, the same family the invoice page invalidates after a
        // mutation.)
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: INVOICE_MONEY_KEY(data.invoiceId) }),
          queryClient.invalidateQueries({ queryKey: INVOICES_PREFIX }),
          queryClient.invalidateQueries({ queryKey: PAYMENTS_PREFIX }),
          queryClient.invalidateQueries({ queryKey: TENANT_DUES_KEY(data.tenantId) }),
        ]);
      }
      setSubmitError(parsed.message);
    } finally {
      submitInFlight.current = false;
      setSubmitLocked(false);
    }
  };

  const err = errors as Record<string, { message?: string }>;

  return (
    <FormPage
      title="Record Offline Payment"
      description="Cash, bank transfer, or offline UPI collection linked to an invoice"
      backHref="/payments"
      error={submitError}
      maxWidth="form"
    >
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <FormCard
            // The submit handler is invoked at event time, not while rendering:
            // the ref inside it must never be read during a render.
            onSubmit={(event) => {
              void handleSubmit(onSubmit)(event);
            }}
            footer={
              <FormActions
                loading={isSubmitting}
                disabled={submitLocked}
                cancelHref="/payments"
                submitLabel="Record Payment"
                divided={false}
              />
            }
          >
            {/* Section 1: Tenant & Financial Summary */}
            <FormSection title="Tenant & Obligation" icon={<UserRound />}>
              <Controller
                name="tenantId"
                control={control}
                render={({ field }) => (
                  <ResourceSelect
                    label="Resident"
                    endpoint="tenants?isActive=true"
                    value={field.value}
                    onChange={field.onChange}
                    placeholder="Search tenant by name or room..."
                    error={err.tenantId?.message}
                    valueKey="_id"
                    labelKey={tenantLabel}
                    sublabelFn={(item) => tenantSublabel(item as { monthlyRent?: number })}
                    dataPath="data"
                  />
                )}
              />

              {/* Intelligent Tenant Context Strip */}
              {tenantLoading ? (
                <div
                  className={clsx(
                    surfaceNestedClass,
                    'mt-3 animate-pulse rounded-(--radius-lg) p-4 text-xs font-medium text-(--color-text-muted)',
                  )}
                >
                  Loading resident financial profile and balance...
                </div>
              ) : tenantProfile ? (
                <div
                  className={clsx(surfaceNestedClass, 'mt-3 space-y-2 rounded-(--radius-lg) p-4')}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-(--border-color) pb-2.5">
                    <div className="flex items-center gap-2">
                      <Home className="h-4 w-4 text-(--color-brand-600)" />
                      {/* The resident and the room this payment settles are one
                          hop away, not a dead end. */}
                      {tenantProfile.room?._id ? (
                        <Link
                          href={`/rooms/${tenantProfile.room._id}`}
                          className="text-xs font-bold text-(--color-brand-600) hover:underline"
                        >
                          Room {tenantProfile.room.roomNumber ?? 'N/A'}
                          {tenantProfile.room.floor?.label
                            ? ` (${tenantProfile.room.floor.label})`
                            : ''}{' '}
                          · Bed {tenantProfile.bedId}
                        </Link>
                      ) : (
                        <span className="text-xs font-bold text-(--color-text-primary)">
                          Room {tenantProfile.room?.roomNumber ?? 'N/A'}
                          {tenantProfile.room?.floor?.label
                            ? ` (${tenantProfile.room.floor.label})`
                            : ''}{' '}
                          · Bed {tenantProfile.bedId}
                        </span>
                      )}
                      <Link
                        href={`/tenants/${tenantProfile._id}`}
                        className="text-2xs font-bold text-(--color-brand-600) hover:underline"
                      >
                        Resident profile
                      </Link>
                    </div>
                    <span className="text-xs font-semibold text-(--color-text-muted)">
                      Rent:{' '}
                      <strong className="text-(--color-text-primary)">
                        {formatCurrency(tenantProfile.monthlyRent)}/mo
                      </strong>
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1 text-xs sm:grid-cols-3">
                    <div>
                      <span className="text-2xs block text-(--color-text-muted)">Deposit Held</span>
                      <span className="font-bold text-(--color-text-primary) tabular-nums">
                        {formatCurrency(tenantProfile.depositPaid)}
                      </span>
                    </div>
                    <div>
                      <span className="text-2xs block text-(--color-text-muted)">
                        Total Unpaid Dues
                      </span>
                      <span
                        className={clsx(
                          'font-bold tabular-nums',
                          (tenantDues?.totalDue ?? 0) > 0
                            ? 'text-(--color-danger-600)'
                            : (tenantDues?.unknownBalanceInvoices ?? 0) > 0
                              ? 'text-(--color-warning-700)'
                              : 'text-(--color-success-600)',
                        )}
                      >
                        {formatCurrency(tenantDues?.totalDue ?? 0)}
                      </span>
                      {(tenantDues?.unknownBalanceInvoices ?? 0) > 0 && (
                        <p className="text-2xs mt-1 font-semibold text-(--color-warning-700)">
                          {(tenantDues?.unknownBalanceInvoices ?? 0) === 1
                            ? 'One invoice has no reported total. That amount is outstanding, never zero, and is missing from the sum above.'
                            : `${tenantDues?.unknownBalanceInvoices} invoices have no reported total. That amount is outstanding, never zero, and is missing from the sum above.`}
                        </p>
                      )}
                    </div>
                    <div>
                      <span className="text-2xs block text-(--color-text-muted)">
                        Unpaid Invoices
                      </span>
                      <span className="font-bold text-(--color-text-primary)">
                        {tenantDues?.unpaidInvoices?.length ?? invoices.length} open
                      </span>
                    </div>
                  </div>
                </div>
              ) : null}

              {/* Invoice selection */}
              <div className="mt-5">
                <label className="text-13 mb-1.5 block font-semibold text-(--color-text-primary)">
                  Select Payable Invoice
                </label>
                {invoicesLoading ? (
                  <div
                    className={clsx(
                      surfaceNestedClass,
                      'rounded-(--radius-lg) p-4 text-center text-xs font-medium text-(--color-text-muted)',
                    )}
                  >
                    Loading payable invoices...
                  </div>
                ) : !tenantId ? (
                  <div
                    className={clsx(
                      surfaceNestedClass,
                      'flex items-center gap-2 rounded-(--radius-lg) p-4 text-xs font-medium text-(--color-text-muted)',
                    )}
                  >
                    <Info className="h-4 w-4 shrink-0 text-(--color-brand-600)" />
                    Select a resident above to inspect payable invoices.
                  </div>
                ) : invoices.length === 0 ? (
                  <div className="space-y-2 rounded-(--radius-lg) border border-(--color-brand-300) bg-(--color-brand-50) p-4 text-xs">
                    <p className="font-bold text-(--color-brand-900)">
                      No unpaid invoices found for this resident.
                    </p>
                    <p className="leading-relaxed text-(--color-brand-700)">
                      All existing invoices are settled. If you need to collect for this month or
                      extra charges, generate a new invoice first.
                    </p>
                    <div className="pt-1">
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => router.push(`/invoices/new?tenantId=${tenantId}`)}
                      >
                        <FilePlus2 className="mr-1 h-3.5 w-3.5" />
                        Generate New Invoice
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {invoices.map((inv) => {
                      const bal = resolveServerBalance(inv, null, duesRemaining);
                      const active = invoiceId === inv._id;
                      return (
                        <button
                          key={inv._id}
                          type="button"
                          onClick={() => {
                            // A re-pick re-reads the office balance: the latch of
                            // the previous selection is dropped.
                            prefilledFor.current = null;
                            setPrefillNonce((n) => n + 1);
                            setValue('invoiceId', inv._id, { shouldValidate: true });
                          }}
                          className={clsx(
                            'relative overflow-hidden rounded-(--radius-lg) border p-3.5 text-left transition-all',
                            active
                              ? 'border-(--color-brand-600) bg-(--color-brand-50) shadow-(--shadow-sm)'
                              : 'border-(--border-color) bg-(--color-card-bg) hover:border-(--color-brand-300)',
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-bold text-(--color-text-primary)">
                              {inv.invoiceNumber}
                            </span>
                            <StatusBadge
                              variant={statusToVariant(inv.status)}
                              label={inv.status.replace(/_/g, ' ')}
                            />
                          </div>
                          <div className="mt-2 flex items-baseline justify-between gap-2 border-t border-(--border-color) pt-2">
                            <span className="text-xs font-medium text-(--color-text-muted)">
                              {formatMonthLabel(inv.month)}
                            </span>
                            <span className="text-sm font-bold text-(--color-danger-700) tabular-nums">
                              {bal != null ? (
                                `${formatCurrency(bal)} due`
                              ) : (
                                <span className="text-(--color-text-muted)">
                                  {formatCurrency(inv.totalAmount)} invoiced
                                </span>
                              )}
                            </span>
                          </div>
                          <div className="text-2xs mt-1 flex items-center justify-between text-(--color-text-muted)">
                            {bal != null ? (
                              <span>Total: {formatCurrency(inv.totalAmount)}</span>
                            ) : (
                              <span>Balance not reported</span>
                            )}
                            {typeof inv.paidAmount === 'number' ? (
                              <span>Paid: {formatCurrency(inv.paidAmount)}</span>
                            ) : null}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
                {err.invoiceId?.message && (
                  <p className="text-12 mt-1.5 font-medium text-(--color-danger-600)" role="alert">
                    {err.invoiceId.message}
                  </p>
                )}
              </div>
            </FormSection>

            {/* Section 2: Settlement Details */}
            <FormSection title="Settlement Details" icon={<Banknote />} divided>
              <FormGrid>
                <div>
                  <Input
                    label={`Collected Amount (${getActiveCurrencySymbol()})`}
                    type="number"
                    step="0.01"
                    error={
                      overpay && balance != null
                        ? `The office reports a balance of ${formatCurrency(balance)} for this invoice, so this amount would be rejected. Record ${formatCurrency(balance)} or less.`
                        : err.amount?.message
                    }
                    leftIcon={<Banknote className="h-4 w-4" />}
                    {...amountField}
                    ref={(el: HTMLInputElement | null) => {
                      // The form and the page both need the field: the form
                      // reads the value on submit, the page checks it before
                      // it fills the amount from the office.
                      amountFieldRef.current = el;
                      amountField.ref(el);
                    }}
                    onChange={(e) => {
                      // The operator typed: no server read may replace it.
                      if (invoiceId) {
                        typedAmounts.current.set(invoiceId, Number(e.target.value) || 0);
                      }
                      amountField.onChange(e);
                    }}
                  />
                  {quickAmounts.length > 0 && !overpay && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {quickAmounts.map((q) => (
                        <button
                          key={q.label}
                          type="button"
                          onClick={() => applyOperatorAmount(q.value)}
                          className={clsx(
                            'text-2xs rounded-full border px-2.5 py-0.5 font-bold transition-colors',
                            Number(amount) === q.value
                              ? 'border-(--color-brand-500) bg-(--color-brand-100) text-(--color-brand-900)'
                              : 'border-(--border-color) bg-(--color-field-bg) text-(--color-text-secondary) hover:border-(--color-brand-300)',
                          )}
                        >
                          {q.label} ({formatCurrency(q.value)})
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <DateTimePicker
                  label="Payment Date & Time"
                  error={err.paidAt?.message}
                  name="paidAt"
                  value={paidAt}
                  onChange={(value) => setValue('paidAt', value, { shouldValidate: true })}
                />
              </FormGrid>

              <div className="mt-4">
                <label className="text-13 mb-1.5 block font-semibold text-(--color-text-primary)">
                  Payment Method
                </label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {METHODS.map((m) => {
                    const Icon = m.icon;
                    const active = method === m.value;
                    return (
                      <button
                        key={m.value}
                        type="button"
                        onClick={() => setValue('method', m.value, { shouldValidate: true })}
                        className={clsx(
                          'flex flex-col items-center gap-1.5 rounded-(--radius-lg) border p-3 transition-all',
                          active
                            ? 'border-(--color-brand-600) bg-(--color-brand-50) shadow-(--shadow-sm)'
                            : 'border-(--border-color) bg-(--color-card-bg) hover:border-(--color-brand-300)',
                        )}
                        aria-pressed={active}
                      >
                        <Icon
                          className={clsx(
                            'h-5 w-5',
                            active ? 'text-(--color-brand-600)' : 'text-(--color-text-muted)',
                          )}
                        />
                        <span
                          className={clsx(
                            'text-xs font-bold',
                            active ? 'text-(--color-brand-900)' : 'text-(--color-text-primary)',
                          )}
                        >
                          {m.label}
                        </span>
                        <span className="text-3xs text-center font-medium text-(--color-text-muted)">
                          {m.hint}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {err.method?.message && (
                  <p className="text-12 mt-1.5 font-medium text-(--color-danger-600)" role="alert">
                    {err.method.message}
                  </p>
                )}
              </div>
            </FormSection>

            {/* Section 3: Notes */}
            <FormSection
              title="Audit & Remarks"
              icon={<ReceiptText />}
              description="Optional remarks, cheque/counter references"
              divided
            >
              <FormFullWidth>
                <Textarea
                  label="Internal Notes"
                  rows={2}
                  placeholder="e.g., Paid via counter cash, verified against bank passbook..."
                  {...register('notes')}
                />
              </FormFullWidth>
            </FormSection>
          </FormCard>
        </div>

        {/* Live Reconciliation Rail */}
        {/* The rail is a card only when there is something to reconcile. An empty preview card with a
            title and a placeholder sentence was one of the three things the picture review of this
            screen asked to go (2026-12-05): before an invoice is chosen the rail is a one-line hint,
            not a box that has to be read to learn it is empty. */}
        <div className="space-y-4 xl:col-span-1">
          {!selectedInvoice && (
            <p className="text-xs leading-relaxed font-medium text-(--color-text-muted) xl:sticky xl:top-6">
              The settlement preview appears once a resident and their unpaid invoice are chosen.
            </p>
          )}

          {selectedInvoice && (
            <div className={clsx(surfaceCardClass, 'sticky top-6 p-5')}>
              <h3 className="font-display text-sm font-bold tracking-tight text-(--color-text-primary)">
                Reconciliation Preview
              </h3>

              <div className="mt-4 space-y-3.5">
                <div
                  className={clsx(
                    surfaceNestedClass,
                    'text-13 space-y-2 rounded-(--radius-lg) p-3.5',
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-(--color-text-muted)">Target Invoice</span>
                    {/* The invoice this collection settles is one hop away. */}
                    <Link
                      href={`/invoices/${selectedInvoice._id}`}
                      className="font-mono text-xs font-bold text-(--color-brand-600) hover:underline"
                    >
                      {selectedInvoice.invoiceNumber}
                    </Link>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-(--color-text-muted)">Billing Month</span>
                    <span className="font-semibold text-(--color-text-primary)">
                      {formatMonthLabel(selectedInvoice.month)}
                    </span>
                  </div>
                  <div className="space-y-1 border-t border-(--border-color) pt-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-(--color-text-muted)">Invoice Total</span>
                      <span className="tabular-nums">
                        {formatCurrency(selectedInvoice.totalAmount)}
                      </span>
                    </div>
                    {typeof paidAmount === 'number' ? (
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-(--color-text-muted)">Already Paid</span>
                        <span className="tabular-nums">{formatCurrency(paidAmount)}</span>
                      </div>
                    ) : null}
                  </div>
                  <div className="flex items-center justify-between border-t border-(--border-color) pt-2">
                    <span className="font-semibold text-(--color-text-muted)">
                      Balance reported now
                    </span>
                    <span className="font-display text-base font-bold text-(--color-danger-700) tabular-nums">
                      {balance != null ? formatCurrency(balance) : 'Not reported'}
                    </span>
                  </div>
                </div>

                <div className="space-y-1 rounded-(--radius-lg) border border-(--color-success-200) bg-(--color-success-50) p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-(--color-success-800)">
                      This Payment
                    </span>
                    <span className="font-display text-lg font-bold text-(--color-success-800) tabular-nums">
                      {formatCurrency(Number(amount) || 0)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t border-(--color-success-200) pt-1 text-xs">
                    <span className="text-(--color-success-700)">
                      Projected balance after, from the balance reported now
                    </span>
                    <span className="font-bold text-(--color-success-900) tabular-nums">
                      {remainingAfter == null
                        ? 'Needs server balance'
                        : formatCurrency(remainingAfter)}
                    </span>
                  </div>
                </div>

                <p className="text-2xs flex items-start gap-1.5 leading-relaxed font-medium text-(--color-text-muted)">
                  <ArrowRight className="mt-0.5 h-3 w-3 shrink-0 text-(--color-brand-600)" />
                  {balance == null ? (
                    <>
                      The office has not reported a balance for this invoice yet. Enter the amount
                      collected; the office decides which amounts it accepts.
                    </>
                  ) : (
                    <>
                      Projection from the balance reported now:{' '}
                      {remainingAfter === 0
                        ? 'this amount would settle the invoice'
                        : `${formatCurrency(remainingAfter)} would still be due`}
                      . The office updates the invoice status when the payment is saved.
                    </>
                  )}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </FormPage>
  );
}

export default function NewPaymentPage() {
  return (
    <Suspense
      fallback={
        <FormPage
          title="Record Offline Payment"
          description="Cash, bank transfer, or offline UPI collection linked to an invoice"
          backHref="/payments"
          isLoading
          maxWidth="form"
        >
          {null}
        </FormPage>
      }
    >
      <NewPaymentForm />
    </Suspense>
  );
}
