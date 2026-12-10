'use client';

import type { CSSProperties } from 'react';
import Link from 'next/link';
import {
  User,
  Home,
  Building,
  Building2,
  MapPin,
  Phone,
  Mail,
  ExternalLink,
} from 'lucide-react';
import { surfaceCardClass } from '@/lib/field-styles';
import { clsx } from 'clsx';
import {
  formatAddress,
  formatCurrency,
  formatDate,
  formatMonth,
  type InvoiceDetail,
  type ResolvedInvoiceContext,
} from './types';

interface InvoiceDocumentCardProps {
  invoice: InvoiceDetail;
  ctx: ResolvedInvoiceContext;
  payProgress: number;
}

export function InvoiceDocumentCard({ invoice, ctx, payProgress }: InvoiceDocumentCardProps) {
  const branding = invoice.pgBranding;

  const lineItems =
    invoice.lineItems && invoice.lineItems.length > 0
      ? invoice.lineItems
      : [
          { description: 'Monthly Rent', amount: invoice.rentAmount },
          ...(invoice.electricityAmount > 0
            ? [{ description: 'Electricity', amount: invoice.electricityAmount }]
            : []),
          ...(invoice.otherCharges > 0
            ? [{ description: 'Other Charges', amount: invoice.otherCharges }]
            : []),
        ];

  return (
    <div className={clsx(surfaceCardClass, 'overflow-hidden lg:col-span-3')}>
      {branding && (branding.pgName || formatAddress(branding.address)) ? (
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-(--border-color) bg-(--color-surface-sunken) px-6 py-4">
          <div>
            <div className="flex items-center gap-1.5">
              <Building2 className="h-4 w-4 text-(--color-brand-600)" />
              <span className="font-display text-sm font-bold text-(--color-text-primary)">
                {branding.pgName || 'Property Management'}
              </span>
            </div>
            {formatAddress(branding.address) ? (
              <p className="text-2xs mt-0.5 flex items-center gap-1 text-(--color-text-muted)">
                <MapPin className="h-3 w-3" />
                {formatAddress(branding.address)}
              </p>
            ) : null}
          </div>
          <div className="text-2xs space-y-0.5 text-right text-(--color-text-secondary)">
            {branding.phone && (
              <p className="flex items-center justify-end gap-1">
                <Phone className="h-3 w-3" />
                {branding.phone}
              </p>
            )}
            {branding.email && (
              <p className="flex items-center justify-end gap-1">
                <Mail className="h-3 w-3" />
                {branding.email}
              </p>
            )}
            {branding.gstNumber && (
              <p className="text-3xs font-mono text-(--color-text-muted)">
                GSTIN: {branding.gstNumber}
              </p>
            )}
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-(--border-color) px-6 py-5">
        <div>
          <p className="font-display text-lg font-bold tracking-tight text-(--color-text-primary)">
            INVOICE
          </p>
          <p className="mt-0.5 font-mono text-xs font-bold text-(--color-brand-700)">
            {invoice.invoiceNumber}
          </p>
        </div>
        <div className="text-right">
          <p className="text-2xs tracking-label font-bold text-(--color-text-muted) uppercase">
            Billing month
          </p>
          <p className="text-sm font-bold text-(--color-text-primary)">
            {formatMonth(invoice.month)}
          </p>
          <p className="text-2xs mt-1 font-medium text-(--color-text-muted)">
            Due {formatDate(invoice.dueDate)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 border-b border-(--border-color) px-6 py-4 sm:grid-cols-2">
        <div>
          <p className="text-2xs tracking-label font-bold text-(--color-text-muted) uppercase">
            Billed to
          </p>
          {ctx.tenantId ? (
            <Link
              href={`/tenants/${ctx.tenantId}`}
              className="group mt-1 inline-flex items-center gap-1.5 text-sm font-bold text-(--color-text-primary) transition-colors hover:text-(--color-brand-600)"
            >
              <User className="h-3.5 w-3.5 text-(--color-text-muted) group-hover:text-(--color-brand-600)" />
              <span className="hover:underline">{ctx.tenantName}</span>
              <ExternalLink className="h-3 w-3 opacity-60 group-hover:opacity-100" />
            </Link>
          ) : (
            <p className="mt-1 flex items-center gap-1.5 text-sm font-bold text-(--color-text-primary)">
              <User className="h-3.5 w-3.5 text-(--color-text-muted)" />
              {ctx.tenantName}
            </p>
          )}
          <div className="mt-1 space-y-0.5 text-xs font-medium text-(--color-text-secondary)">
            <span className="flex items-center gap-1.5">
              <Home className="h-3 w-3 text-(--color-text-muted)" />
              {ctx.roomId ? (
                <Link
                  href={`/rooms/${ctx.roomId}`}
                  className="hover:text-(--color-brand-600) hover:underline"
                >
                  Room {ctx.roomNumber}
                </Link>
              ) : (
                `Room ${ctx.roomNumber}`
              )}
              {ctx.bedId ? ` · Bed ${ctx.bedId}` : ''}
            </span>
            <span className="mt-0.5 flex items-center gap-1.5">
              <Building className="h-3 w-3 text-(--color-text-muted)" />
              {ctx.floorId ? (
                <Link
                  href={`/floors/${ctx.floorId}`}
                  className="hover:text-(--color-brand-600) hover:underline"
                >
                  {ctx.floorName}
                </Link>
              ) : (
                ctx.floorName
              )}
            </span>
          </div>
        </div>
        {ctx.tenantPhone && (
          <div className="sm:text-right">
            <p className="text-2xs tracking-label font-bold text-(--color-text-muted) uppercase">
              Contact
            </p>
            <p className="mt-1 text-sm font-semibold text-(--color-text-primary)">
              {ctx.tenantPhone}
            </p>
          </div>
        )}
      </div>

      <div className="w-full text-sm">
        <div className="text-2xs flex items-center justify-between border-b border-(--border-color) bg-(--color-field-bg) px-6 py-3 font-bold tracking-wider text-(--color-text-muted) uppercase">
          <span>Description</span>
          <span className="text-right">Amount</span>
        </div>
        <div className="divide-y divide-(--border-color)">
          {lineItems.map((item, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between px-6 py-3 font-semibold text-(--color-text-primary)"
            >
              <span>{item.description}</span>
              <span className="text-right tabular-nums">{formatCurrency(item.amount)}</span>
            </div>
          ))}
        </div>
        <div className="border-t border-(--border-color)">
          <div className="text-13 flex items-center justify-between px-6 py-2.5 font-semibold text-(--color-text-secondary)">
            <span>Subtotal</span>
            <span className="text-right font-semibold text-(--color-text-primary) tabular-nums">
              {formatCurrency(invoice.totalAmount)}
            </span>
          </div>
          <div className="font-display text-15 flex items-center justify-between border-t border-(--border-color) bg-(--color-field-bg) px-6 py-3 font-bold text-(--color-text-primary)">
            <span>Amount due</span>
            <span className="text-right tabular-nums">{formatCurrency(invoice.balance)}</span>
          </div>
        </div>
      </div>

      <div className="border-t border-(--border-color) px-6 py-4">
        <div className="flex items-center justify-between gap-3">
          <p className="text-2xs tracking-label font-bold text-(--color-text-muted) uppercase">
            Payment progress
          </p>
          <p className="text-xs font-bold text-(--color-text-primary) tabular-nums">
            {payProgress}%
          </p>
        </div>
        <div
          className="mt-2 h-2 overflow-hidden rounded-(--radius-full) bg-(--chart-track)"
          role="progressbar"
          aria-valuenow={payProgress}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Payment progress"
        >
          <div
            className="h-full w-(--pay-progress) rounded-(--radius-full) bg-(--color-success-500) transition-all duration-500"
            style={{ '--pay-progress': `${payProgress}%` } as CSSProperties}
          />
        </div>
      </div>
    </div>
  );
}
