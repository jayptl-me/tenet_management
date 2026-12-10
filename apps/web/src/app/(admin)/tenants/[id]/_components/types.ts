import { api } from '@/lib/api';
import type { StayCalendarEvent } from '@/components/ui/TenantStayCalendar';

export function buildTenantCalendarEvents(
  activity: ActivityEvent[] | undefined,
  invoices: RecentInvoice[] | undefined,
): StayCalendarEvent[] {
  const invoiceEvents: StayCalendarEvent[] = asRows(invoices)
    .filter((r) => typeof r.month === 'string' && /^\d{4}-\d{2}$/.test(r.month))
    .map((r) => ({
      id: `invoice-${r._id}`,
      date: `${r.month}-01`,
      type: 'notice',
      title: `Invoice ${r.invoiceNumber ?? r._id.slice(-6)}`,
      subtitle: r.month ?? '',
    }));
  const activityEvents: StayCalendarEvent[] = asRows(activity).map((e) => ({
    id: e.id,
    date: e.date,
    type: e.type,
    title: e.title,
    subtitle: e.subtitle,
  }));
  return [...activityEvents, ...invoiceEvents];
}

export function isCheckoutBlocked(duesData: CheckoutDues | null): boolean {
  return Boolean(
    duesData &&
      (duesData.totalDue > 0 ||
        duesData.pendingPayments > 0 ||
        duesData.unpaidInvoices.some((inv) => (inv.remaining ?? inv.totalAmount) > 0.001)),
  );
}

export async function downloadTenantPdf(endpoint: string, filename: string): Promise<void> {
  const blob = await api.get(endpoint).blob();
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

export interface UnpaidInvoiceRow {
  _id: string;
  invoiceNumber: string;
  month: string;
  totalAmount: number;
  remaining?: number;
  status: string;
}

export interface CheckoutDues {
  totalDue: number;
  unpaidInvoices: UnpaidInvoiceRow[];
  electricityDues: number;
  depositHeld: number;
  pendingPayments: number;
  checkedOut: boolean;
}

export interface RoomOption {
  _id: string;
  roomNumber: string;
  sharingType: number;
  monthlyRent: number;
  floor?: { label: string; floorNumber?: number };
}

export interface TenantDetail {
  _id: string;
  user?: { name: string; email: string; phone: string };
  room?: { _id: string; roomNumber: string; floor?: { _id: string; label: string } };
  bedId: string;
  monthlyRent: number;
  depositPaid: number;
  moveInDate: string;
  moveOutDate: string | null;
  isActive: boolean;
  documents?: {
    idType?: 'aadhaar' | 'passport' | 'voter_id' | 'driving_license';
    idNumberMasked?: string;
    idUrl?: string;
    photoUrl?: string;
    isVerified?: boolean;
    verifiedAt?: string;
    consentGiven?: boolean;
    consentTimestamp?: string;
    aadhaarUrl?: string;
  };
  emergencyContact?: { name?: string; phone?: string; relation?: string };
  verificationProfile?: {
    fatherOrSpouseName?: string;
    dob?: string;
    gender?: 'male' | 'female' | 'other';
    bloodGroup?: string;
    identificationMark?: string;
    permanentAddress?: {
      street?: string;
      city?: string;
      district?: string;
      state?: string;
      pincode?: string;
      policeStation?: string;
    };
    occupation?: {
      category?: 'salaried' | 'student' | 'business' | 'other';
      organizationName?: string;
      officeAddress?: string;
      idNumber?: string;
      contactPhone?: string;
    };
    localReferences?: Array<{
      name?: string;
      phone?: string;
      address?: string;
      relation?: string;
    }>;
    stayPurpose?: string;
  };
  createdAt: string;
}

export type GuardianLink = {
  _id: string;
  name: string;
  phone?: string;
  relation?: string;
  isActive?: boolean;
};

export type RecentPayment = {
  _id: string;
  amount: number;
  status: string;
  createdAt: string;
};

export type RecentInvoice = {
  _id: string;
  invoiceNumber?: string;
  month?: string;
  totalAmount?: number;
  status?: string;
};

export type RecentComplaint = {
  _id: string;
  title: string;
  status: string;
  priority?: string;
};

export type ActivityEvent = {
  id: string;
  type: string;
  title: string;
  subtitle?: string;
  date: string;
};

export function formatCurrency(amount: number | null | undefined): string {
  if (amount == null) return '₹0';
  try {
    return `₹${amount.toLocaleString('en-IN')}`;
  } catch {
    return `₹${amount}`;
  }
}

export function formatDate(d: string | null | undefined): string {
  if (!d) return '—';
  try {
    return new Date(d).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return d;
  }
}

export function asRows<T>(data: T[] | undefined): T[] {
  return Array.isArray(data) ? data : [];
}
