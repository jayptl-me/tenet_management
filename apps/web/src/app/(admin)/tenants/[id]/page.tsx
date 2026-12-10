'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import { useParams, useRouter } from 'next/navigation';
import {
  Mail,
  Phone,
  Calendar,
  Home,
  Banknote,
  LogOut,
  MessageCircle,
  Copy,
  AlertTriangle,
  CreditCard,
  Loader2,
  User,
  Shield,
  Pencil,
  FileText,
  Activity,
  Users,
  Receipt,
  RotateCcw,
  ExternalLink,
  Printer,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { parseApiError } from '@/lib/errorParser';
import { errorMessage } from '@/lib/query';
import { useApiQuery } from '@/hooks/useApiQuery';
import { Button } from '@/components/ui/Button';
import { StatCard } from '@/components/ui/StatCard';
import { StatusBadge, statusToVariant } from '@/components/ui/StatusBadge';
import { TenantActivityTimeline } from '@/components/ui/TenantActivityTimeline';
import { TenantStayCalendar, type StayCalendarEvent } from '@/components/ui/TenantStayCalendar';
import { DocumentUpload } from '@/components/ui/DocumentUpload';
import { FormPage } from '@/components/ui/FormPage';
import { DetailCard, DetailList, DetailRow } from '@/components/ui/DetailCard';
import { ResourceSelect } from '@/components/ui/ResourceSelect';
import { OccupancyBedPicker } from '@/components/ui/OccupancyBedPicker';
import { Modal } from '@/components/ui/Modal';
import { generateWhatsAppUrl, copyToClipboard } from '@/lib/whatsapp';

interface UnpaidInvoiceRow {
  _id: string;
  invoiceNumber: string;
  month: string;
  totalAmount: number;
  remaining?: number;
  status: string;
}

interface CheckoutDues {
  totalDue: number;
  unpaidInvoices: UnpaidInvoiceRow[];
  electricityDues: number;
  depositHeld: number;
  pendingPayments: number;
  checkedOut: boolean;
}

interface RoomOption {
  _id: string;
  roomNumber: string;
  sharingType: number;
  monthlyRent: number;
  floor?: { label: string; floorNumber?: number };
}

interface TenantDetail {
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

const TENANT_KEY = ['tenants', 'detail'] as const;
const TENANT_DUES_KEY = ['tenants', 'dues'] as const;
const TENANT_PAYMENTS_KEY = ['tenants', 'payments'] as const;
const TENANT_INVOICES_KEY = ['tenants', 'invoices'] as const;
const TENANT_COMPLAINTS_KEY = ['tenants', 'complaints'] as const;
const TENANT_ACTIVITY_KEY = ['tenants', 'activity'] as const;
const TENANT_GUARDIANS_KEY = ['guardians', 'by-tenant'] as const;

type GuardianLink = {
  _id: string;
  name: string;
  phone?: string;
  relation?: string;
  isActive?: boolean;
};
type RecentPayment = { _id: string; amount: number; status: string; createdAt: string };
type RecentInvoice = {
  _id: string;
  invoiceNumber?: string;
  month?: string;
  totalAmount?: number;
  status?: string;
};
type RecentComplaint = { _id: string; title: string; status: string; priority?: string };
type ActivityEvent = { id: string; type: string; title: string; subtitle?: string; date: string };

function formatCurrency(amount: number | null | undefined): string {
  if (amount == null) return '₹0';
  try {
    return `₹${amount.toLocaleString('en-IN')}`;
  } catch {
    return `₹${amount}`;
  }
}

function formatDate(d: string | null | undefined): string {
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

function asRows<T>(data: T[] | undefined): T[] {
  return Array.isArray(data) ? data : [];
}

export default function TenantDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;
  const queryClient = useQueryClient();

  const [error, setError] = useState('');
  const [showCheckoutModal, setShowCheckoutModal] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [checkingOut, setCheckingOut] = useState(false);
  const [reinstating, setReinstating] = useState(false);
  const [showReinstatePlacement, setShowReinstatePlacement] = useState(false);
  const [reinstateRoomId, setReinstateRoomId] = useState('');
  const [reinstateBedId, setReinstateBedId] = useState('');
  const [reinstateError, setReinstateError] = useState('');
  const [statementLoading, setStatementLoading] = useState(false);

  const {
    data,
    isPending: isLoading,
    error: queryError,
  } = useApiQuery<TenantDetail>([...TENANT_KEY, id], `tenants/${id}`, { enabled: !!id });
  const tenant = data ?? null;

  const duesQuery = useApiQuery<CheckoutDues>([...TENANT_DUES_KEY, id], `tenants/${id}/dues`, {
    enabled: !!id,
  });
  const guardiansQuery = useApiQuery<GuardianLink[]>(
    [...TENANT_GUARDIANS_KEY, id],
    `guardians?tenantId=${id}&limit=20`,
    { enabled: !!id },
  );
  const paymentsQuery = useApiQuery<RecentPayment[]>(
    [...TENANT_PAYMENTS_KEY, id],
    `tenants/${id}/payments`,
    { enabled: !!id },
  );
  const invoicesQuery = useApiQuery<RecentInvoice[]>(
    [...TENANT_INVOICES_KEY, id],
    `tenants/${id}/invoices`,
    { enabled: !!id },
  );
  const complaintsQuery = useApiQuery<RecentComplaint[]>(
    [...TENANT_COMPLAINTS_KEY, id],
    `tenants/${id}/complaints`,
    { enabled: !!id },
  );
  const activityQuery = useApiQuery<ActivityEvent[]>(
    [...TENANT_ACTIVITY_KEY, id],
    `tenants/${id}/activity`,
    { enabled: !!id },
  );

  const guardians = asRows(guardiansQuery.data).slice(0, 5);
  const recentPayments = asRows(paymentsQuery.data).slice(0, 5);
  const recentInvoices = asRows(invoicesQuery.data).slice(0, 5);
  const recentComplaints = asRows(complaintsQuery.data).slice(0, 5);
  const relatedError =
    guardiansQuery.isError &&
    paymentsQuery.isError &&
    invoicesQuery.isError &&
    complaintsQuery.isError
      ? 'Could not load related records'
      : '';

  const invoiceEvents: StayCalendarEvent[] = asRows(invoicesQuery.data)
    .filter((r) => typeof r.month === 'string' && /^\d{4}-\d{2}$/.test(r.month))
    .map((r) => ({
      id: `invoice-${r._id}`,
      date: `${r.month}-01`,
      type: 'notice',
      title: `Invoice ${r.invoiceNumber ?? r._id.slice(-6)}`,
      subtitle: r.month ?? '',
    }));
  const activityEvents: StayCalendarEvent[] = asRows(activityQuery.data).map((e) => ({
    id: e.id,
    date: e.date,
    type: e.type,
    title: e.title,
    subtitle: e.subtitle,
  }));
  const calendarEvents = [...activityEvents, ...invoiceEvents];

  const duesData = duesQuery.data ?? null;
  const duesLoading = duesQuery.isPending || duesQuery.isFetching;
  const duesErrorMessage = duesQuery.isError
    ? errorMessage(duesQuery.error) || 'Failed to fetch dues summary'
    : '';

  const handleCheckoutClick = () => {
    if (!tenant) return;
    setShowCheckoutModal(true);
    setCheckoutError('');
    void duesQuery.refetch();
  };

  const checkoutBlocked = Boolean(
    duesData &&
    (duesData.totalDue > 0 ||
      duesData.pendingPayments > 0 ||
      duesData.unpaidInvoices.some((inv) => (inv.remaining ?? inv.totalAmount) > 0.001)),
  );

  const handleConfirmCheckout = async () => {
    if (!tenant || checkoutBlocked) return;
    setCheckingOut(true);
    setCheckoutError('');
    try {
      await api.post(`tenants/${tenant._id}/checkout`, { json: {} }).json();
      setShowCheckoutModal(false);
      window.location.reload();
    } catch (err) {
      setCheckoutError((await parseApiError(err)).message);
    } finally {
      setCheckingOut(false);
    }
  };

  const handleReinstate = async (body: { roomId?: string; bedId?: string } = {}) => {
    if (!tenant) return;
    setReinstating(true);
    setReinstateError('');
    setError('');
    try {
      const payload = body.roomId && body.bedId ? { roomId: body.roomId, bedId: body.bedId } : {};
      await api.post(`tenants/${tenant._id}/reinstate`, { json: payload }).json();
      window.location.reload();
    } catch (err) {
      const parsed = await parseApiError(err);
      if (parsed.code === 'BED_OCCUPIED') {
        setShowReinstatePlacement(true);
        setReinstateError(
          'Original bed is occupied. Choose a free room and bed, then reinstate again.',
        );
        if (!reinstateRoomId && tenant.room?._id) {
          setReinstateRoomId(tenant.room._id);
        }
      } else {
        setReinstateError(parsed.message);
        setError(parsed.message);
      }
    } finally {
      setReinstating(false);
    }
  };

  const [verifyingKyc, setVerifyingKyc] = useState(false);
  const [downloadingPolicePdf, setDownloadingPolicePdf] = useState(false);

  const handleDownloadPolicePdf = async () => {
    if (!tenant) return;
    setDownloadingPolicePdf(true);
    try {
      const response = await api.get(`tenants/${tenant._id}/police-verification.pdf`);
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `police-verification-${(tenant.user?.name || 'resident').toLowerCase().replace(/\s+/g, '-')}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success('Police verification PDF generated successfully');
    } catch {
      toast.error('Failed to generate police verification PDF');
    } finally {
      setDownloadingPolicePdf(false);
    }
  };

  const handleVerifyKyc = async () => {
    if (!tenant) return;
    setVerifyingKyc(true);
    try {
      await api.post(`tenants/${tenant._id}/verify-kyc`).json();
      toast.success('KYC verified successfully');
      queryClient.invalidateQueries({ queryKey: [...TENANT_KEY, tenant._id] });
    } catch {
      toast.error('Failed to verify KYC');
    } finally {
      setVerifyingKyc(false);
    }
  };

  const loadError = errorMessage(queryError) || error;

  if (!isLoading && (loadError || !tenant)) {
    return (
      <FormPage
        title="Tenant Details"
        description="View tenant information"
        backHref="/tenants"
        error={loadError || 'Tenant not found'}
        maxWidth="4xl"
      />
    );
  }

  return (
    <FormPage
      title={tenant?.user?.name ?? 'Tenant Details'}
      description={
        tenant ? `Bed ${tenant.bedId} · Room ${tenant.room?.roomNumber ?? 'N/A'}` : undefined
      }
      backHref="/tenants"
      isLoading={isLoading}
      maxWidth="4xl"
      badge={
        tenant ? (
          <StatusBadge
            variant={statusToVariant(tenant.isActive ? 'active' : 'checked_out')}
            label={tenant.isActive ? 'Active' : 'Inactive'}
          />
        ) : undefined
      }
      actions={
        tenant ? (
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              loading={downloadingPolicePdf}
              onClick={handleDownloadPolicePdf}
            >
              <FileText className="h-4 w-4 text-(--color-brand-600)" />
              Police Form
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => router.push(`/tenants/${tenant._id}/edit`)}
            >
              <Pencil className="h-4 w-4" />
              Edit
            </Button>
          </div>
        ) : undefined
      }
    >
      {tenant && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              title="Monthly Rent"
              value={formatCurrency(tenant.monthlyRent)}
              icon={<Banknote className="h-4 w-4" />}
              variant="default"
            />
            <StatCard
              title="Deposit"
              value={formatCurrency(tenant.depositPaid)}
              icon={<CreditCard className="h-4 w-4" />}
              variant="brand"
            />
            <StatCard
              title="Move-in"
              value={formatDate(tenant.moveInDate)}
              icon={<Calendar className="h-4 w-4" />}
              variant="default"
            />
            <StatCard
              title="Move-out"
              value={formatDate(tenant.moveOutDate)}
              icon={<Calendar className="h-4 w-4" />}
              variant="default"
            />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <DetailCard title="Contact" icon={<User />}>
              <DetailList>
                <DetailRow
                  label="Email"
                  value={
                    <span className="inline-flex items-center gap-1.5">
                      <Mail className="h-3.5 w-3.5 text-(--color-text-muted)" />
                      {tenant.user?.email ?? 'N/A'}
                    </span>
                  }
                />
                <DetailRow
                  label="Phone"
                  value={
                    <span className="inline-flex items-center gap-1.5">
                      <Phone className="h-3.5 w-3.5 text-(--color-text-muted)" />
                      {tenant.user?.phone ?? 'N/A'}
                    </span>
                  }
                />
              </DetailList>
            </DetailCard>

            <DetailCard title="Room" icon={<Home />}>
              <DetailList>
                <DetailRow
                  label="Room Number"
                  value={
                    tenant.room?._id ? (
                      <Link
                        href={`/rooms/${tenant.room._id}`}
                        className="inline-flex items-center gap-1 font-semibold text-(--color-brand-600) underline-offset-2 hover:underline"
                      >
                        Room {tenant.room.roomNumber}
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Link>
                    ) : (
                      (tenant.room?.roomNumber ?? 'N/A')
                    )
                  }
                />
                <DetailRow
                  label="Floor"
                  value={
                    tenant.room?.floor?._id ? (
                      <Link
                        href={`/floors/${tenant.room.floor._id}`}
                        className="inline-flex items-center gap-1 font-semibold text-(--color-brand-600) underline-offset-2 hover:underline"
                      >
                        {tenant.room.floor.label}
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Link>
                    ) : (
                      (tenant.room?.floor?.label ?? 'N/A')
                    )
                  }
                />
                <DetailRow
                  label="Bed ID"
                  value={<span className="font-mono text-sm font-bold">{tenant.bedId}</span>}
                />
              </DetailList>
            </DetailCard>
          </div>

          <DetailCard
            title="Outstanding Dues"
            icon={<Receipt />}
            action={
              <div className="flex items-center gap-2">
                {duesData && (
                  <StatusBadge
                    variant={duesData.totalDue > 0 ? 'warning' : 'success'}
                    label={
                      duesData.totalDue > 0
                        ? `${formatCurrency(duesData.totalDue)} Due`
                        : 'All Clear'
                    }
                  />
                )}
                {tenant.isActive && (
                  <Button variant="primary" size="sm" onClick={handleCheckoutClick}>
                    <LogOut className="h-3.5 w-3.5" />
                    Check Out
                  </Button>
                )}
              </div>
            }
          >
            {duesQuery.isPending ? (
              <div className="flex items-center gap-2 py-4 text-sm text-(--color-text-muted)">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading dues summary...
              </div>
            ) : duesQuery.isError && !duesData ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-(--radius-lg) border border-(--color-danger-300) bg-(--color-danger-50) p-3 text-sm font-semibold text-(--color-danger-700)">
                <span>{duesErrorMessage}</span>
                <Button variant="outline" size="sm" onClick={() => void duesQuery.refetch()}>
                  Retry
                </Button>
              </div>
            ) : duesData ? (
              <div className="space-y-5">
                <div className="grid grid-cols-2 gap-4 border-b border-(--border-color) pb-4 sm:grid-cols-4">
                  <div>
                    <p className="text-2xs font-semibold tracking-wider text-(--color-text-muted) uppercase">
                      Total Pending Dues
                    </p>
                    <p className="mt-1 font-mono text-base font-bold text-(--color-text-primary) tabular-nums">
                      {formatCurrency(duesData.totalDue)}
                    </p>
                  </div>
                  <div>
                    <p className="text-2xs font-semibold tracking-wider text-(--color-text-muted) uppercase">
                      Electricity Dues
                    </p>
                    <p className="mt-1 font-mono text-base font-bold text-(--color-text-primary) tabular-nums">
                      {formatCurrency(duesData.electricityDues)}
                    </p>
                  </div>
                  <div>
                    <p className="text-2xs font-semibold tracking-wider text-(--color-text-muted) uppercase">
                      Deposit Held
                    </p>
                    <p className="mt-1 font-mono text-base font-bold text-(--color-text-primary) tabular-nums">
                      {formatCurrency(duesData.depositHeld)}
                    </p>
                  </div>
                  <div>
                    <p className="text-2xs font-semibold tracking-wider text-(--color-text-muted) uppercase">
                      Unresolved Payments
                    </p>
                    <p className="mt-1 font-mono text-base font-bold text-(--color-text-primary) tabular-nums">
                      {duesData.pendingPayments}
                    </p>
                  </div>
                </div>

                <div>
                  <p className="text-2xs mb-2 font-semibold tracking-wider text-(--color-text-muted) uppercase">
                    Unpaid Invoices
                    {duesData.unpaidInvoices.length > 0
                      ? ` (${duesData.unpaidInvoices.length})`
                      : ''}
                  </p>
                  {duesData.unpaidInvoices.length === 0 ? (
                    <p className="text-sm text-(--color-text-muted)">No unpaid invoices.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {duesData.unpaidInvoices.map((inv) => (
                        <Link
                          key={inv._id}
                          href={`/invoices/${inv._id}`}
                          className="group flex w-full items-center justify-between rounded-(--radius-lg) border border-(--border-color) px-3.5 py-2.5 text-sm transition-all hover:border-(--border-color-hover) hover:bg-(--color-field-bg)"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="font-mono text-xs font-bold text-(--color-brand-600) group-hover:underline">
                              {inv.invoiceNumber}
                            </span>
                            <span className="text-xs text-(--color-text-muted)">{inv.month}</span>
                          </div>
                          <div className="flex shrink-0 items-center gap-2.5">
                            <div className="text-right">
                              <span className="font-mono font-bold text-(--color-text-primary) tabular-nums">
                                {formatCurrency(
                                  inv.remaining != null ? inv.remaining : inv.totalAmount,
                                )}
                              </span>
                              {inv.remaining != null && inv.remaining !== inv.totalAmount && (
                                <p className="text-3xs font-semibold text-(--color-text-muted) tabular-nums">
                                  of {formatCurrency(inv.totalAmount)}
                                </p>
                              )}
                            </div>
                            <StatusBadge
                              variant={statusToVariant(inv.status ?? 'unpaid')}
                              label={inv.status ?? 'unpaid'}
                            />
                            <ExternalLink className="h-3.5 w-3.5 text-(--color-text-muted) transition-colors group-hover:text-(--color-brand-600)" />
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : null}
          </DetailCard>

          {(tenant.emergencyContact?.name || tenant.emergencyContact?.phone) && (
            <DetailCard title="Emergency Contact" icon={<Shield />} variant="warning">
              <DetailList>
                <DetailRow label="Name" value={tenant.emergencyContact.name ?? '—'} />
                <DetailRow label="Phone" value={tenant.emergencyContact.phone ?? '—'} />
                <DetailRow label="Relation" value={tenant.emergencyContact.relation ?? '—'} />
              </DetailList>
            </DetailCard>
          )}

          {/* ── Statutory Police Verification & Legal Profile ── */}
          <DetailCard
            title="Police Verification & Legal Profile"
            icon={<Shield />}
            action={
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  loading={downloadingPolicePdf}
                  onClick={handleDownloadPolicePdf}
                >
                  <Printer className="mr-1 h-3.5 w-3.5" />
                  Print Police PDF
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => router.push(`/tenants/${tenant._id}/edit`)}
                >
                  <Pencil className="mr-1 h-3.5 w-3.5" />
                  Edit Profile
                </Button>
              </div>
            }
          >
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <DetailList>
                <DetailRow
                  label="Father / Spouse Name"
                  value={tenant.verificationProfile?.fatherOrSpouseName ?? '—'}
                />
                <DetailRow
                  label="Date of Birth"
                  value={
                    tenant.verificationProfile?.dob
                      ? formatDate(tenant.verificationProfile.dob)
                      : '—'
                  }
                />
                <DetailRow
                  label="Gender & Blood Group"
                  value={
                    [
                      tenant.verificationProfile?.gender
                        ? tenant.verificationProfile.gender.toUpperCase()
                        : null,
                      tenant.verificationProfile?.bloodGroup
                        ? `Blood Group: ${tenant.verificationProfile.bloodGroup}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(' · ') || '—'
                  }
                />
                <DetailRow
                  label="Identification Mark"
                  value={tenant.verificationProfile?.identificationMark ?? '—'}
                />
                <DetailRow
                  label="Purpose of Stay"
                  value={tenant.verificationProfile?.stayPurpose ?? 'Employment / Education'}
                />
              </DetailList>

              <DetailList>
                <DetailRow
                  label="Permanent Address"
                  value={
                    tenant.verificationProfile?.permanentAddress?.city
                      ? [
                          tenant.verificationProfile.permanentAddress.street,
                          tenant.verificationProfile.permanentAddress.city,
                          tenant.verificationProfile.permanentAddress.state,
                          tenant.verificationProfile.permanentAddress.pincode,
                        ]
                          .filter(Boolean)
                          .join(', ')
                      : '—'
                  }
                />
                <DetailRow
                  label="Native Police Station"
                  value={
                    tenant.verificationProfile?.permanentAddress?.policeStation ? (
                      <span className="font-semibold text-(--color-brand-700)">
                        {tenant.verificationProfile.permanentAddress.policeStation}
                      </span>
                    ) : (
                      '—'
                    )
                  }
                />
                <DetailRow
                  label="Occupation / Institute"
                  value={
                    tenant.verificationProfile?.occupation?.organizationName
                      ? `${tenant.verificationProfile.occupation.organizationName} (${tenant.verificationProfile.occupation.category ?? 'employed'})`
                      : '—'
                  }
                />
                <DetailRow
                  label="Local References (City)"
                  value={
                    tenant.verificationProfile?.localReferences &&
                    tenant.verificationProfile.localReferences.length > 0
                      ? tenant.verificationProfile.localReferences
                          .map((r) => `${r.name || 'Reference'} (${r.phone || 'No phone'})`)
                          .join('; ')
                      : '—'
                  }
                />
              </DetailList>
            </div>
          </DetailCard>

          <DetailCard
            title="Documents & KYC"
            icon={<FileText />}
            action={
              tenant.documents?.isVerified ? (
                <span className="rounded-full bg-(--color-success-50) px-2.5 py-1 text-xs font-semibold text-(--color-success-700)">
                  KYC Verified
                </span>
              ) : (tenant.documents?.idUrl || tenant.documents?.aadhaarUrl) &&
                tenant.documents?.photoUrl ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleVerifyKyc}
                  loading={verifyingKyc}
                >
                  Verify KYC
                </Button>
              ) : null
            }
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <DocumentUpload
                tenantId={tenant._id}
                docType={tenant.documents?.idType || 'aadhaar'}
                currentUrl={tenant.documents?.idUrl || tenant.documents?.aadhaarUrl}
                idNumberMasked={tenant.documents?.idNumberMasked}
                isVerified={tenant.documents?.isVerified}
                onUploaded={() => {
                  queryClient.invalidateQueries({ queryKey: [...TENANT_KEY, tenant._id] });
                }}
              />
              <DocumentUpload
                tenantId={tenant._id}
                docType="photo"
                currentUrl={tenant.documents?.photoUrl}
                isVerified={tenant.documents?.isVerified}
                onUploaded={() => {
                  queryClient.invalidateQueries({ queryKey: [...TENANT_KEY, tenant._id] });
                }}
              />
            </div>
          </DetailCard>

          <DetailCard title="Actions" icon={<MessageCircle />}>
            <div className="flex flex-wrap gap-3">
              <Button
                variant="primary"
                onClick={() => {
                  const p = tenant.user?.phone ?? '';
                  window.open(
                    generateWhatsAppUrl(
                      p,
                      `Hi ${tenant.user?.name ?? 'Tenant'}, regarding your stay...`,
                    ),
                    '_blank',
                    'noopener,noreferrer',
                  );
                }}
                disabled={!tenant.user?.phone}
              >
                <MessageCircle className="h-4 w-4" /> WhatsApp
              </Button>
              <Button
                variant="outline"
                onClick={() =>
                  copyToClipboard(
                    `${tenant.user?.name ?? 'Tenant'} | ${tenant.user?.phone ?? ''} | Room ${tenant.room?.roomNumber ?? 'N/A'} | Bed ${tenant.bedId}`,
                  )
                }
              >
                <Copy className="h-4 w-4" /> Copy Info
              </Button>
              <Button
                variant="outline"
                loading={statementLoading}
                onClick={async () => {
                  if (!tenant) return;
                  setStatementLoading(true);
                  try {
                    // Must use the authenticated ky client — window.open omits the JWT.
                    const blob = await api.get(`tenants/${tenant._id}/statement.pdf`).blob();
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `statement-${tenant.user?.name?.replace(/\s+/g, '-').toLowerCase() ?? 'tenant'}.pdf`;
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                    URL.revokeObjectURL(url);
                  } catch {
                    toast.error('Failed to download statement. Ensure you are logged in.');
                  } finally {
                    setStatementLoading(false);
                  }
                }}
              >
                <Printer className="h-4 w-4" /> Statement of Account
              </Button>
              <Button
                variant="outline"
                loading={downloadingPolicePdf}
                onClick={handleDownloadPolicePdf}
              >
                <FileText className="h-4 w-4 text-(--color-brand-600)" /> Police Verification Form
              </Button>
              {tenant.isActive && (
                <Button variant="danger" onClick={handleCheckoutClick}>
                  <LogOut className="h-4 w-4" /> Check Out
                </Button>
              )}
              {!tenant.isActive && (
                <Button
                  variant="primary"
                  loading={reinstating && !showReinstatePlacement}
                  onClick={() => void handleReinstate()}
                >
                  <RotateCcw className="h-4 w-4" /> Reinstate
                </Button>
              )}
            </div>
            {!tenant.isActive && (showReinstatePlacement || reinstateError) && (
              <div className="mt-4 space-y-3 rounded-(--radius-lg) border border-(--border-color) bg-(--color-field-bg) p-4">
                {reinstateError && (
                  <p className="text-13 font-semibold text-(--color-danger-700)">
                    {reinstateError}
                  </p>
                )}
                {showReinstatePlacement && (
                  <>
                    <p className="text-sm font-bold text-(--color-text-primary)">
                      Place on a different bed
                    </p>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <ResourceSelect
                        label="Room"
                        endpoint="rooms?isActive=true"
                        value={reinstateRoomId}
                        onChange={(val) => {
                          setReinstateRoomId(val);
                          setReinstateBedId('');
                        }}
                        placeholder="Select room..."
                        valueKey="_id"
                        labelKey={(item) => {
                          const r = item as unknown as RoomOption;
                          return `Room ${r.roomNumber} - ${r.floor?.label ?? '?'}`;
                        }}
                        sublabelFn={(item) => {
                          const r = item as unknown as RoomOption;
                          return `Rs ${r.monthlyRent}/mo · ${r.sharingType} sharing`;
                        }}
                        dataPath="data"
                      />
                      <OccupancyBedPicker
                        roomId={reinstateRoomId || null}
                        value={reinstateBedId}
                        onChange={setReinstateBedId}
                        label="Bed"
                      />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="primary"
                        size="sm"
                        loading={reinstating}
                        disabled={!reinstateRoomId || !reinstateBedId}
                        onClick={() =>
                          void handleReinstate({
                            roomId: reinstateRoomId,
                            bedId: reinstateBedId,
                          })
                        }
                      >
                        <RotateCcw className="h-4 w-4" /> Reinstate to selected bed
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={reinstating}
                        onClick={() => {
                          setShowReinstatePlacement(false);
                          setReinstateError('');
                          setReinstateBedId('');
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </>
                )}
              </div>
            )}
          </DetailCard>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <DetailCard title="Guardians" icon={<Users />}>
              {relatedError && guardians.length === 0 ? (
                <p className="text-sm text-(--color-text-muted)">{relatedError}</p>
              ) : guardians.length === 0 ? (
                <div className="space-y-2">
                  <p className="text-sm text-(--color-text-muted)">No guardians linked.</p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => router.push(`/guardians/new?tenantId=${tenant._id}`)}
                  >
                    Add guardian
                  </Button>
                </div>
              ) : (
                <div className="space-y-2">
                  {guardians.map((g) => (
                    <button
                      key={g._id}
                      type="button"
                      className="flex w-full items-center justify-between rounded-(--radius-md) border border-(--border-color) px-3 py-2 text-left text-sm hover:bg-(--color-field-bg)"
                      onClick={() => router.push(`/guardians/${g._id}`)}
                    >
                      <span>
                        <span className="font-semibold text-(--color-text-primary)">{g.name}</span>
                        <span className="ml-2 text-xs text-(--color-text-muted) capitalize">
                          {g.relation ?? ''}
                        </span>
                      </span>
                      <ExternalLink className="h-3.5 w-3.5 text-(--color-text-muted)" />
                    </button>
                  ))}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => router.push(`/guardians?tenantId=${tenant._id}`)}
                  >
                    View all guardians
                  </Button>
                </div>
              )}
            </DetailCard>

            <DetailCard title="Recent payments" icon={<CreditCard />}>
              {recentPayments.length === 0 ? (
                <div className="space-y-2">
                  <p className="text-sm text-(--color-text-muted)">No payments yet.</p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => router.push(`/payments/new?tenantId=${tenant._id}`)}
                  >
                    Record payment
                  </Button>
                </div>
              ) : (
                <div className="space-y-2">
                  {recentPayments.map((p) => (
                    <button
                      key={p._id}
                      type="button"
                      className="flex w-full items-center justify-between rounded-(--radius-md) border border-(--border-color) px-3 py-2 text-left text-sm hover:bg-(--color-field-bg)"
                      onClick={() => router.push(`/payments/${p._id}`)}
                    >
                      <span className="font-semibold">{formatCurrency(p.amount)}</span>
                      <StatusBadge
                        variant={statusToVariant(p.status)}
                        label={p.status.replace(/_/g, ' ')}
                      />
                    </button>
                  ))}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => router.push(`/payments/new?tenantId=${tenant._id}`)}
                  >
                    Record payment
                  </Button>
                </div>
              )}
            </DetailCard>

            <DetailCard title="Recent invoices" icon={<Receipt />}>
              {recentInvoices.length === 0 ? (
                <div className="space-y-2">
                  <p className="text-sm text-(--color-text-muted)">No invoices yet.</p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => router.push(`/invoices/new?tenantId=${tenant._id}`)}
                  >
                    Generate invoice
                  </Button>
                </div>
              ) : (
                <div className="space-y-2">
                  {recentInvoices.map((inv) => (
                    <button
                      key={inv._id}
                      type="button"
                      className="group flex w-full items-center justify-between rounded-(--radius-md) border border-(--border-color) px-3 py-2 text-left text-sm transition-all hover:border-(--border-color-hover) hover:bg-(--color-field-bg)"
                      onClick={() => router.push(`/invoices/${inv._id}`)}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="font-mono text-xs font-bold text-(--color-brand-700) group-hover:underline">
                          {inv.invoiceNumber ?? inv._id.slice(-6)}
                        </span>
                        {inv.month && (
                          <span className="text-xs text-(--color-text-muted)">{inv.month}</span>
                        )}
                      </span>
                      <div className="flex shrink-0 items-center gap-2.5">
                        <span className="font-semibold text-(--color-text-primary) tabular-nums">
                          {formatCurrency(inv.totalAmount ?? 0)}
                        </span>
                        <StatusBadge
                          variant={statusToVariant(inv.status ?? 'pending')}
                          label={inv.status ?? 'pending'}
                        />
                        <ExternalLink className="h-3.5 w-3.5 text-(--color-text-muted) opacity-0 transition-opacity group-hover:opacity-100" />
                      </div>
                    </button>
                  ))}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => router.push(`/invoices/new?tenantId=${tenant._id}`)}
                  >
                    Generate invoice
                  </Button>
                </div>
              )}
            </DetailCard>

            <DetailCard title="Recent complaints" icon={<AlertTriangle />}>
              {recentComplaints.length === 0 ? (
                <p className="text-sm text-(--color-text-muted)">No complaints.</p>
              ) : (
                <div className="space-y-2">
                  {recentComplaints.map((c) => (
                    <button
                      key={c._id}
                      type="button"
                      className="flex w-full items-center justify-between rounded-(--radius-md) border border-(--border-color) px-3 py-2 text-left text-sm hover:bg-(--color-field-bg)"
                      onClick={() => router.push(`/complaints/${c._id}`)}
                    >
                      <span className="truncate font-semibold">{c.title}</span>
                      <StatusBadge
                        variant={statusToVariant(c.status)}
                        label={c.status.replace(/_/g, ' ')}
                      />
                    </button>
                  ))}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      router.push(
                        `/complaints?search=${encodeURIComponent(tenant.user?.name ?? '')}`,
                      )
                    }
                  >
                    View all complaints
                  </Button>
                </div>
              )}
            </DetailCard>
          </div>

          <Modal
            open={showCheckoutModal}
            onClose={() => {
              setShowCheckoutModal(false);
              setCheckoutError('');
            }}
            title={`Checkout ${tenant.user?.name ?? 'Tenant'}`}
            description="All dues must be cleared before a tenant can be checked out"
            size="lg"
            loading={checkingOut}
            footer={
              <>
                <Button
                  variant="outline"
                  onClick={() => {
                    setShowCheckoutModal(false);
                    setCheckoutError('');
                  }}
                  disabled={checkingOut}
                >
                  Cancel
                </Button>
                <Button
                  variant="danger"
                  onClick={() => void handleConfirmCheckout()}
                  loading={checkingOut}
                  disabled={duesLoading || duesQuery.isError || !duesData || checkoutBlocked}
                >
                  <LogOut className="h-4 w-4" /> Confirm Checkout
                </Button>
              </>
            }
          >
            {duesLoading && !duesData ? (
              <div className="flex items-center justify-center gap-2 py-8">
                <Loader2 className="h-5 w-5 animate-spin text-(--color-warning-500)" />
                <span className="text-13 font-semibold text-(--color-text-muted)">
                  Loading dues...
                </span>
              </div>
            ) : checkoutError || duesErrorMessage ? (
              <div className="text-13 rounded-(--radius-lg) border border-(--color-danger-300) bg-(--color-danger-50) p-3 font-semibold text-(--color-danger-700)">
                {checkoutError || duesErrorMessage}
              </div>
            ) : duesData ? (
              <div className="space-y-4">
                {duesQuery.isFetching && (
                  <div className="flex items-center gap-2 text-xs font-semibold text-(--color-text-muted)">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Refreshing latest dues...
                  </div>
                )}
                <div className="rounded-(--radius-lg) border border-(--border-color) bg-(--color-field-bg) p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-(--color-text-primary)">
                      Total Pending Dues
                    </span>
                    <span className="text-lg font-extrabold text-(--color-text-primary)">
                      {formatCurrency(duesData.totalDue)}
                    </span>
                  </div>
                  <div className="text-12 mt-2 grid grid-cols-2 gap-2 font-semibold text-(--color-text-muted)">
                    <div>Electricity: {formatCurrency(duesData.electricityDues)}</div>
                    <div>Deposit Held: {formatCurrency(duesData.depositHeld)}</div>
                    <div>Unresolved Payments: {duesData.pendingPayments}</div>
                  </div>
                </div>
                {duesData.unpaidInvoices.length > 0 && (
                  <div>
                    <p className="mb-2 text-sm font-bold text-(--color-text-primary)">
                      Unpaid Invoices ({duesData.unpaidInvoices.length})
                    </p>
                    <div className="max-h-40 space-y-1 overflow-y-auto">
                      {duesData.unpaidInvoices.map((inv) => (
                        <button
                          key={inv._id}
                          type="button"
                          onClick={() => router.push(`/invoices/${inv._id}`)}
                          className="group flex w-full items-center justify-between rounded-(--radius-lg) border border-(--border-color) px-3 py-2 text-left text-sm transition-all hover:border-(--border-color-hover) hover:bg-(--color-field-bg)"
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-(--color-brand-600) group-hover:underline">
                              {inv.invoiceNumber}
                            </span>
                            <span className="text-xs text-(--color-text-muted)">{inv.month}</span>
                          </div>
                          <div className="flex items-center gap-2.5">
                            <div className="text-right">
                              <span className="font-bold text-(--color-text-primary) tabular-nums">
                                {formatCurrency(
                                  inv.remaining != null ? inv.remaining : inv.totalAmount,
                                )}
                              </span>
                              {inv.remaining != null && inv.remaining !== inv.totalAmount && (
                                <p className="text-3xs font-semibold text-(--color-text-muted) tabular-nums">
                                  of {formatCurrency(inv.totalAmount)}
                                </p>
                              )}
                            </div>
                            <StatusBadge
                              variant={statusToVariant(inv.status ?? 'unpaid')}
                              label={inv.status ?? 'unpaid'}
                            />
                            <ExternalLink className="h-3.5 w-3.5 text-(--color-text-muted) opacity-0 transition-opacity group-hover:opacity-100" />
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {checkoutBlocked ? (
                  <div className="text-13 rounded-(--radius-lg) border border-(--color-danger-300) bg-(--color-danger-50) p-3 font-semibold text-(--color-danger-700)">
                    {duesData.totalDue > 0 || duesData.unpaidInvoices.length > 0
                      ? 'Clear all unpaid invoice balances before checkout.'
                      : 'Resolve pending or overdue payments before checkout.'}
                  </div>
                ) : (
                  <div className="text-13 rounded-(--radius-lg) border border-(--color-success-300) bg-(--color-success-50) p-3 font-semibold text-(--color-success-700)">
                    No pending dues. Safe to checkout.
                  </div>
                )}
              </div>
            ) : null}
          </Modal>

          <DetailCard title="Tenancy Calendar" icon={<Calendar />}>
            <TenantStayCalendar
              moveInDate={tenant.moveInDate}
              moveOutDate={tenant.moveOutDate}
              isActive={tenant.isActive}
              events={calendarEvents}
            />
          </DetailCard>

          <DetailCard title="Activity Timeline" icon={<Activity />}>
            <TenantActivityTimeline tenantId={tenant._id} />
          </DetailCard>
        </div>
      )}
    </FormPage>
  );
}
