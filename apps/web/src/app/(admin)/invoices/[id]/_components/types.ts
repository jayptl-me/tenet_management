export interface LineItem {
  description: string;
  amount: number;
}

export interface PaymentRecord {
  _id: string;
  amount: number;
  method: string;
  status: string;
  paidAt?: string;
  utrNumber?: string;
}

export interface UserInfo {
  name: string;
  email?: string;
  phone?: string;
}

export interface TenantInfo {
  _id: string;
  bedId?: string | null;
  userId?: UserInfo;
  roomId?: {
    _id: string;
    roomNumber: string;
    floorId?: { _id?: string; label?: string; floorNumber?: number };
  };
}

export interface AddressObject {
  line1?: string;
  line2?: string;
  city?: string;
  state?: string;
  pincode?: string;
}

export interface PgBranding {
  pgName?: string;
  tagline?: string;
  address?: string | AddressObject;
  phone?: string;
  email?: string;
  gstNumber?: string;
  upiId?: string;
  upiPayeeName?: string;
}

export interface ElectricityDetails {
  billId: string;
  month: string;
  billStatus: string;
  previousReading: number;
  currentReading: number;
  unitsConsumed: number;
  ratePerUnit: number;
  roomTotalAmount: number;
  tenantShare: number;
  billImageUrl?: string | null;
}

export interface InvoiceDetail {
  _id: string;
  invoiceNumber: string;
  tenantId?: TenantInfo | string;
  month: string;
  lineItems: LineItem[];
  rentAmount: number;
  electricityAmount: number;
  otherCharges: number;
  totalAmount: number;
  paidAmount: number;
  balance: number;
  status: string;
  dueDate?: string;
  createdAt: string;
  updatedAt?: string;
  payments?: PaymentRecord[];
  whatsAppUrl?: string;
  pgBranding?: PgBranding;
  electricityDetails?: ElectricityDetails | null;
}

export interface ResolvedInvoiceContext {
  tenantId?: string;
  tenantName: string;
  tenantPhone?: string;
  bedId?: string | null;
  roomId?: string;
  roomNumber: string;
  floorId?: string;
  floorName: string;
}

export function formatCurrency(amount: number | null | undefined): string {
  if (amount == null) return '₹0';
  try {
    return `₹${amount.toLocaleString('en-IN')}`;
  } catch {
    return `₹${amount}`;
  }
}

export function formatDate(dateStr: string | undefined): string {
  if (!dateStr) return 'N/A';
  try {
    return new Date(dateStr).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return dateStr;
  }
}

export function formatMonth(month: string): string {
  try {
    const [y, m] = month.split('-');
    const date = new Date(Number(y), Number(m) - 1, 1);
    return date.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  } catch {
    return month;
  }
}

export function formatAddress(address: PgBranding['address']): string {
  if (!address) return '';
  if (typeof address === 'string') return address;
  return [address.line1, address.line2, address.city, address.state, address.pincode]
    .filter(Boolean)
    .join(', ');
}

export function daysPastDue(dueDate: string | undefined): number | null {
  if (!dueDate) return null;
  const due = new Date(dueDate);
  if (Number.isNaN(due.getTime())) return null;
  return Math.floor((Date.now() - due.getTime()) / (24 * 60 * 60 * 1000));
}

export function resolveInvoiceContext(invoice: InvoiceDetail | null): ResolvedInvoiceContext {
  const tenantRaw = invoice?.tenantId;
  const tenantObj = typeof tenantRaw === 'object' && tenantRaw !== null ? tenantRaw : undefined;
  const tenantId = tenantObj?._id ?? (typeof tenantRaw === 'string' ? tenantRaw : undefined);
  const tenantName = tenantObj?.userId?.name ?? 'N/A';
  const tenantPhone = tenantObj?.userId?.phone;

  const roomObj = tenantObj?.roomId;
  const roomId = roomObj?._id;
  const roomNumber = roomObj?.roomNumber ?? 'N/A';

  const floorData = roomObj?.floorId;
  const floorObj = typeof floorData === 'object' && floorData !== null ? floorData : undefined;
  const floorId = floorObj?._id ?? (typeof floorData === 'string' ? floorData : undefined);
  const floorName =
    floorObj?.label ?? (floorObj?.floorNumber != null ? `Floor ${floorObj.floorNumber}` : 'N/A');

  return {
    tenantId,
    tenantName,
    tenantPhone,
    bedId: tenantObj?.bedId,
    roomId,
    roomNumber,
    floorId,
    floorName,
  };
}
