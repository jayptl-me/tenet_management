'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useParams, useRouter } from 'next/navigation';
import { Calendar, Pencil, FileText, Activity } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { parseApiError } from '@/lib/errorParser';
import { errorMessage } from '@/lib/query';
import { useApiQuery } from '@/hooks/useApiQuery';
import { Button } from '@/components/ui/Button';
import { StatusBadge, statusToVariant } from '@/components/ui/StatusBadge';
import { TenantActivityTimeline } from '@/components/ui/TenantActivityTimeline';
import { TenantStayCalendar } from '@/components/ui/TenantStayCalendar';
import { FormPage } from '@/components/ui/FormPage';
import { DetailCard } from '@/components/ui/DetailCard';
import {
  asRows,
  buildTenantCalendarEvents,
  downloadTenantPdf,
  isCheckoutBlocked,
  type ActivityEvent,
  type CheckoutDues,
  type GuardianLink,
  type RecentComplaint,
  type RecentInvoice,
  type RecentPayment,
  type TenantDetail,
} from './_components/types';
import { TenantProfileSections } from './_components/TenantProfileSections';
import { TenantActionsCard } from './_components/TenantActionsCard';
import { TenantRelatedRecords } from './_components/TenantRelatedRecords';
import { TenantCheckoutModal } from './_components/TenantCheckoutModal';

const TENANT_KEY = ['tenants', 'detail'] as const;
const TENANT_PAYMENTS_KEY = ['tenants', 'payments'] as const;
const TENANT_INVOICES_KEY = ['tenants', 'invoices'] as const;
const TENANT_COMPLAINTS_KEY = ['tenants', 'complaints'] as const;
const TENANT_ACTIVITY_KEY = ['tenants', 'activity'] as const;
const TENANT_GUARDIANS_KEY = ['guardians', 'by-tenant'] as const;

export default function TenantDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;
  const queryClient = useQueryClient();

  const [error, setError] = useState('');
  const [showCheckoutModal, setShowCheckoutModal] = useState(false);
  const [duesLoading, setDuesLoading] = useState(false);
  const [duesData, setDuesData] = useState<CheckoutDues | null>(null);
  const [checkoutError, setCheckoutError] = useState('');
  const [checkingOut, setCheckingOut] = useState(false);
  const [reinstating, setReinstating] = useState(false);
  const [showReinstatePlacement, setShowReinstatePlacement] = useState(false);
  const [reinstateRoomId, setReinstateRoomId] = useState('');
  const [reinstateBedId, setReinstateBedId] = useState('');
  const [reinstateError, setReinstateError] = useState('');
  const [statementLoading, setStatementLoading] = useState(false);
  const [verifyingKyc, setVerifyingKyc] = useState(false);
  const [downloadingPolicePdf, setDownloadingPolicePdf] = useState(false);

  const {
    data,
    isPending: isLoading,
    error: queryError,
  } = useApiQuery<TenantDetail>([...TENANT_KEY, id], `tenants/${id}`, { enabled: !!id });
  const tenant = data ?? null;

  const guardiansQuery = useApiQuery<GuardianLink[]>([...TENANT_GUARDIANS_KEY, id], `guardians?tenantId=${id}&limit=20`, { enabled: !!id });
  const paymentsQuery = useApiQuery<RecentPayment[]>([...TENANT_PAYMENTS_KEY, id], `tenants/${id}/payments`, { enabled: !!id });
  const invoicesQuery = useApiQuery<RecentInvoice[]>([...TENANT_INVOICES_KEY, id], `tenants/${id}/invoices`, { enabled: !!id });
  const complaintsQuery = useApiQuery<RecentComplaint[]>([...TENANT_COMPLAINTS_KEY, id], `tenants/${id}/complaints`, { enabled: !!id });
  const activityQuery = useApiQuery<ActivityEvent[]>([...TENANT_ACTIVITY_KEY, id], `tenants/${id}/activity`, { enabled: !!id });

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

  const calendarEvents = buildTenantCalendarEvents(activityQuery.data, invoicesQuery.data);

  const handleCheckoutClick = async () => {
    if (!tenant) return;
    setShowCheckoutModal(true);
    setDuesLoading(true);
    setDuesData(null);
    setCheckoutError('');
    try {
      const res = await api
        .get(`tenants/${tenant._id}/dues`)
        .json<{ success: boolean; data: CheckoutDues }>();
      setDuesData(res.data);
    } catch {
      setCheckoutError('Failed to fetch dues summary');
    } finally {
      setDuesLoading(false);
    }
  };

  const checkoutBlocked = isCheckoutBlocked(duesData);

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

  const handleDownloadPolicePdf = async () => {
    if (!tenant) return;
    setDownloadingPolicePdf(true);
    try {
      const slug = (tenant.user?.name || 'resident').toLowerCase().replace(/\s+/g, '-');
      await downloadTenantPdf(`tenants/${tenant._id}/police-verification.pdf`, `police-verification-${slug}.pdf`);
      toast.success('Police verification PDF generated successfully');
    } catch {
      toast.error('Failed to generate police verification PDF');
    } finally {
      setDownloadingPolicePdf(false);
    }
  };

  const handleDownloadStatement = async () => {
    if (!tenant) return;
    setStatementLoading(true);
    try {
      const slug = tenant.user?.name?.replace(/\s+/g, '-').toLowerCase() ?? 'tenant';
      await downloadTenantPdf(`tenants/${tenant._id}/statement.pdf`, `statement-${slug}.pdf`);
    } catch {
      toast.error('Failed to download statement. Ensure you are logged in.');
    } finally {
      setStatementLoading(false);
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
          <TenantProfileSections
            tenant={tenant}
            downloadingPolicePdf={downloadingPolicePdf}
            verifyingKyc={verifyingKyc}
            onDownloadPolicePdf={handleDownloadPolicePdf}
            onEdit={() => router.push(`/tenants/${tenant._id}/edit`)}
            onVerifyKyc={handleVerifyKyc}
            onDocumentUploaded={() => {
              queryClient.invalidateQueries({ queryKey: [...TENANT_KEY, tenant._id] });
            }}
          />

          <TenantActionsCard
            tenant={tenant}
            statementLoading={statementLoading}
            downloadingPolicePdf={downloadingPolicePdf}
            reinstating={reinstating}
            showReinstatePlacement={showReinstatePlacement}
            reinstateRoomId={reinstateRoomId}
            reinstateBedId={reinstateBedId}
            reinstateError={reinstateError}
            onDownloadStatement={() => void handleDownloadStatement()}
            onDownloadPolicePdf={() => void handleDownloadPolicePdf()}
            onCheckoutClick={() => void handleCheckoutClick()}
            onReinstate={(body) => void handleReinstate(body)}
            onReinstateRoomChange={(val) => {
              setReinstateRoomId(val);
              setReinstateBedId('');
            }}
            onReinstateBedChange={setReinstateBedId}
            onCancelReinstatePlacement={() => {
              setShowReinstatePlacement(false);
              setReinstateError('');
              setReinstateBedId('');
            }}
          />

          <TenantRelatedRecords
            tenant={tenant}
            guardians={guardians}
            recentPayments={recentPayments}
            recentInvoices={recentInvoices}
            recentComplaints={recentComplaints}
            relatedError={relatedError}
            onNavigate={(href) => router.push(href)}
          />

          <TenantCheckoutModal
            open={showCheckoutModal}
            tenantName={tenant.user?.name ?? 'Tenant'}
            duesLoading={duesLoading}
            duesData={duesData}
            checkoutError={checkoutError}
            checkingOut={checkingOut}
            checkoutBlocked={checkoutBlocked}
            onClose={() => {
              setShowCheckoutModal(false);
              setDuesData(null);
              setCheckoutError('');
            }}
            onConfirm={() => void handleConfirmCheckout()}
            onOpenInvoice={(invId) => router.push(`/invoices/${invId}`)}
          />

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
