import QRCode from 'qrcode';
import {
  resolvePaymentRail,
  resolveRegionalProfile,
  type IPaymentRailConfig,
  type IRegionalProfile,
  type PaymentRailType,
} from '@pg/types';
import { AppConfig } from '../models/appConfig.js';

export interface UpiParams {
  upiId: string;
  payeeName: string;
  amount?: number;
  transactionNote?: string;
  transactionRef?: string;
}

export interface PaymentInstructionsResult {
  railType: PaymentRailType;
  upiEnabled: boolean;
  qrDataUrl: string | null;
  upiDeepLink: string | null;
  upiId: string | null;
  payeeName: string;
  bankDetails: {
    accountName?: string;
    bankName?: string;
    accountNumber?: string;
    routingCode?: string;
    routingLabel?: string;
    iban?: string;
  } | null;
  paymentLinkUrl: string | null;
  instructionsText: string;
}

/**
 * Constructs a UPI deep link string per NPCI specification.
 * https://www.npci.org.in/UPI_Linking_Specifications.pdf
 */
export function generateUpiDeepLink(params: UpiParams): string {
  const parts: string[] = [`pa=${encodeURIComponent(params.upiId)}`];
  parts.push(`pn=${encodeURIComponent(params.payeeName)}`);

  if (params.amount !== undefined && params.amount > 0) {
    // UPI amount format: two decimal places, no currency symbol
    parts.push(`am=${params.amount.toFixed(2)}`);
  }

  if (params.transactionNote) {
    parts.push(`tn=${encodeURIComponent(params.transactionNote)}`);
  }

  if (params.transactionRef) {
    parts.push(`tr=${encodeURIComponent(params.transactionRef)}`);
  }

  // mode=02 = UPI Intent (opens any UPI app)
  parts.push('mode=02');

  return `upi://pay?${parts.join('&')}`;
}

/**
 * Generates both the UPI deep link and a QR code data URL for the given params.
 */
export async function generateUpiQr(params: UpiParams): Promise<{
  qrDataUrl: string;
  upiDeepLink: string;
}> {
  const upiDeepLink = generateUpiDeepLink(params);
  const qrDataUrl = await QRCode.toDataURL(upiDeepLink, {
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 300,
    color: { dark: '#1A1A1A', light: '#FFFFFF' },
  });

  return { qrDataUrl, upiDeepLink };
}

/**
 * Generates a short transaction reference from an invoice ID for the UPI `tr` parameter.
 * UPI `tr` field max length is 35 chars.
 */
export function generateTransactionRef(invoiceId: string): string {
  // Take last 8 chars of invoice ID (the sequential part) for readability
  const short = invoiceId.replace(/^INV-/, '').slice(-12);
  return `PG-${short}`;
}

/**
 * Fetches the PG's UPI config from AppConfig.
 * Returns empty upiId when UPI rail is disabled.
 */
export async function getPgUpiConfig(): Promise<{
  upiId: string;
  upiPayeeName: string;
  upiEnabled: boolean;
  paymentRail: IPaymentRailConfig;
  regional: IRegionalProfile;
}> {
  const config = await AppConfig.findOne().lean();
  const regional = resolveRegionalProfile(config?.regional);
  const paymentRail = resolvePaymentRail(config?.paymentRail, regional);
  const payeeName = config?.upiPayeeName ?? config?.pgName ?? 'PG Management';

  if (!paymentRail.upiEnabled || paymentRail.type !== 'upi') {
    return {
      upiId: '',
      upiPayeeName: payeeName,
      upiEnabled: false,
      paymentRail,
      regional,
    };
  }

  if (!config || !config.upiId) {
    return {
      upiId: '',
      upiPayeeName: payeeName,
      upiEnabled: true,
      paymentRail,
      regional,
    };
  }
  return {
    upiId: config.upiId,
    upiPayeeName: payeeName,
    upiEnabled: true,
    paymentRail,
    regional,
  };
}

/**
 * Builds pluggable payment instructions for an invoice based on the active AppConfig payment rail.
 * Renders UPI deep links and QR codes only when the UPI rail is enabled.
 */
export async function getPaymentInstructions(params: {
  amount: number;
  invoiceNumber: string;
  config?: {
    pgName?: string;
    upiId?: string;
    upiPayeeName?: string;
    regional?: Partial<IRegionalProfile> | null;
    paymentRail?: Partial<IPaymentRailConfig> | null;
  } | null;
}): Promise<PaymentInstructionsResult> {
  const doc = params.config !== undefined ? params.config : await AppConfig.findOne().lean();
  const regional = resolveRegionalProfile(doc?.regional);
  const paymentRail = resolvePaymentRail(doc?.paymentRail, regional);
  const payeeName = doc?.upiPayeeName ?? doc?.pgName ?? 'PG Management';

  if (paymentRail.upiEnabled && paymentRail.type === 'upi') {
    const upiId = doc?.upiId?.trim() || '';
    const txnRef = generateTransactionRef(params.invoiceNumber);
    if (upiId) {
      const { qrDataUrl, upiDeepLink } = await generateUpiQr({
        upiId,
        payeeName,
        amount: params.amount,
        transactionNote: `Invoice ${params.invoiceNumber}`,
        transactionRef: txnRef,
      });
      return {
        railType: 'upi',
        upiEnabled: true,
        qrDataUrl,
        upiDeepLink,
        upiId,
        payeeName,
        bankDetails: null,
        paymentLinkUrl: null,
        instructionsText: `Pay via UPI: ${upiId} (${payeeName}). Reference: ${txnRef}`,
      };
    }
    return {
      railType: 'upi',
      upiEnabled: true,
      qrDataUrl: null,
      upiDeepLink: null,
      upiId: null,
      payeeName,
      bankDetails: null,
      paymentLinkUrl: null,
      instructionsText:
        paymentRail.paymentInstructions || 'Contact the property office for UPI payment details.',
    };
  }

  if (paymentRail.type === 'payment_link') {
    const link = paymentRail.paymentLinkUrl?.trim() || null;
    const lines = [
      link ? `Pay online: ${link}` : null,
      paymentRail.paymentInstructions?.trim() || null,
      `Reference: ${params.invoiceNumber}`,
    ].filter(Boolean);
    return {
      railType: 'payment_link',
      upiEnabled: false,
      qrDataUrl: null,
      upiDeepLink: null,
      upiId: null,
      payeeName,
      bankDetails: null,
      paymentLinkUrl: link,
      instructionsText:
        lines.join('\n') || 'Contact the property office for online payment instructions.',
    };
  }

  // bank_transfer (default non-UPI rail)
  const routingLabel = paymentRail.bankRoutingLabel || 'Routing / Sort Code';
  const bankDetails = {
    accountName: paymentRail.bankAccountName || payeeName,
    bankName: paymentRail.bankName,
    accountNumber: paymentRail.bankAccountNumber,
    routingCode: paymentRail.bankRoutingCode,
    routingLabel,
    iban: paymentRail.bankIban,
  };
  const lines = [
    bankDetails.bankName ? `Bank: ${bankDetails.bankName}` : null,
    bankDetails.accountName ? `Account Name: ${bankDetails.accountName}` : null,
    bankDetails.accountNumber ? `Account Number: ${bankDetails.accountNumber}` : null,
    bankDetails.routingCode ? `${routingLabel}: ${bankDetails.routingCode}` : null,
    bankDetails.iban ? `IBAN: ${bankDetails.iban}` : null,
    `Reference: ${params.invoiceNumber}`,
    paymentRail.paymentInstructions?.trim() || null,
  ].filter(Boolean);

  return {
    railType: 'bank_transfer',
    upiEnabled: false,
    qrDataUrl: null,
    upiDeepLink: null,
    upiId: null,
    payeeName,
    bankDetails,
    paymentLinkUrl: null,
    instructionsText:
      lines.join('\n') || 'Contact the property office for bank transfer instructions.',
  };
}
