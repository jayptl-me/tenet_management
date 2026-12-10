'use client';

import {
  Mail,
  Phone,
  Calendar,
  Home,
  Banknote,
  CreditCard,
  User,
  Shield,
  Pencil,
  FileText,
  Printer,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { StatCard } from '@/components/ui/StatCard';
import { DocumentUpload } from '@/components/ui/DocumentUpload';
import { DetailCard, DetailList, DetailRow } from '@/components/ui/DetailCard';
import { formatCurrency, formatDate, type TenantDetail } from './types';

interface TenantProfileSectionsProps {
  tenant: TenantDetail;
  downloadingPolicePdf: boolean;
  verifyingKyc: boolean;
  onDownloadPolicePdf: () => void;
  onEdit: () => void;
  onVerifyKyc: () => void;
  onDocumentUploaded: () => void;
}

export function TenantProfileSections({
  tenant,
  downloadingPolicePdf,
  verifyingKyc,
  onDownloadPolicePdf,
  onEdit,
  onVerifyKyc,
  onDocumentUploaded,
}: TenantProfileSectionsProps) {
  return (
    <>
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
            <DetailRow label="Room Number" value={tenant.room?.roomNumber ?? 'N/A'} />
            <DetailRow label="Floor" value={tenant.room?.floor?.label ?? 'N/A'} />
            <DetailRow
              label="Bed ID"
              value={<span className="font-mono text-sm font-bold">{tenant.bedId}</span>}
            />
          </DetailList>
        </DetailCard>
      </div>

      {(tenant.emergencyContact?.name || tenant.emergencyContact?.phone) && (
        <DetailCard title="Emergency Contact" icon={<Shield />} variant="warning">
          <DetailList>
            <DetailRow label="Name" value={tenant.emergencyContact.name ?? '—'} />
            <DetailRow label="Phone" value={tenant.emergencyContact.phone ?? '—'} />
            <DetailRow label="Relation" value={tenant.emergencyContact.relation ?? '—'} />
          </DetailList>
        </DetailCard>
      )}

      <DetailCard
        title="Police Verification & Legal Profile"
        icon={<Shield />}
        action={
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              loading={downloadingPolicePdf}
              onClick={onDownloadPolicePdf}
            >
              <Printer className="mr-1 h-3.5 w-3.5" />
              Print Police PDF
            </Button>
            <Button size="sm" variant="ghost" onClick={onEdit}>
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
            <Button size="sm" variant="outline" onClick={onVerifyKyc} loading={verifyingKyc}>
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
            onUploaded={onDocumentUploaded}
          />
          <DocumentUpload
            tenantId={tenant._id}
            docType="photo"
            currentUrl={tenant.documents?.photoUrl}
            isVerified={tenant.documents?.isVerified}
            onUploaded={onDocumentUploaded}
          />
        </div>
      </DetailCard>
    </>
  );
}
