import { describe, it, expect } from 'vitest';
import mongoose from 'mongoose';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { User } from '../models/user.js';
import { Tenant } from '../models/tenant.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { generateSingleInvoice } from '../services/invoice.service.js';
import {
  deletePayment,
  getPaymentsMonthSummary,
  recordOfflinePayment,
  submitUtrPayment,
  verifyUtrPayment,
  voidPayment,
} from '../services/payment.service.js';

async function seedTenantWithInvoice(rent = 10000, month = '2026-09') {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const floor = await Floor.create({
    floorNumber: 66,
    label: `Pay Floor ${suffix}`,
    totalRooms: 1,
  });
  const room = await Room.create({
    roomNumber: `P${suffix.slice(-5)}`,
    floorId: floor._id,
    sharingType: 2,
    monthlyRent: rent,
    beds: Room.generateBeds(2),
  });
  const user = await User.create({
    name: 'Pay Resident',
    email: `pay-${suffix}@example.com`,
    phone: `+91966${String(Date.now()).slice(-7)}`,
    passwordHash: 'Password123!',
    role: 'tenant',
    isActive: true,
  });
  const tenant = await Tenant.create({
    userId: user._id,
    roomId: room._id,
    bedId: 'A',
    moveInDate: new Date('2026-01-01'),
    monthlyRent: rent,
    isActive: true,
  });
  const invoice = await generateSingleInvoice({ tenantId: String(tenant._id), month });
  const adminId = String(new mongoose.Types.ObjectId());
  return { user, tenant, invoice, adminId, month };
}

describe('payment.service', () => {
  it('reconciles partial and full offline payments and rejects overpayment', async () => {
    const { tenant, invoice, adminId, month } = await seedTenantWithInvoice(10000, '2026-09');

    // Overpayment rejected
    await expect(
      recordOfflinePayment(
        {
          tenantId: String(tenant._id),
          invoiceId: String(invoice._id),
          amount: 12000,
          method: 'cash',
          paidAt: new Date().toISOString(),
        },
        adminId,
      ),
    ).rejects.toThrow(/exceeds remaining balance/i);

    // Partial offline payment of 4000 reconciles pending row and creates residual 6000 pending row
    const first = (await recordOfflinePayment(
      {
        tenantId: String(tenant._id),
        invoiceId: String(invoice._id),
        amount: 4000,
        method: 'cash',
        paidAt: new Date().toISOString(),
        notes: 'Partial cash',
      },
      adminId,
    )) as Record<string, unknown>;

    expect(first.status).toBe('paid');
    expect(first.amount).toBe(4000);

    const invAfterPartial = await Invoice.findById(invoice._id).lean();
    expect(invAfterPartial?.status).toBe('partial');

    const summaryMid = await getPaymentsMonthSummary(month);
    expect(summaryMid.collected).toBe(4000);
    expect(summaryMid.expected).toBe(10000);
    expect(summaryMid.pending).toBe(6000);

    // Remaining 6000 completes the invoice
    await recordOfflinePayment(
      {
        tenantId: String(tenant._id),
        invoiceId: String(invoice._id),
        amount: 6000,
        method: 'bank_transfer',
        paidAt: new Date().toISOString(),
      },
      adminId,
    );

    const invPaid = await Invoice.findById(invoice._id).lean();
    expect(invPaid?.status).toBe('paid');

    const summaryFinal = await getPaymentsMonthSummary(month);
    expect(summaryFinal.collected).toBe(10000);
    expect(summaryFinal.pending).toBe(0);
  });

  it('handles UTR submission, duplicate guard, rejection, approval, void, and delete guard', async () => {
    const { user, invoice, adminId } = await seedTenantWithInvoice(8000, '2026-10');

    // Submit UTR updates existing open pending row
    const sub1 = await submitUtrPayment(
      { invoiceId: String(invoice._id), utrNumber: 'UTR123456789' },
      String(user._id),
    );
    expect(sub1.created).toBe(false);
    const paymentId = String((sub1.data as Record<string, unknown>)._id);

    // Duplicate UTR rejected
    await expect(
      submitUtrPayment(
        { invoiceId: String(invoice._id), utrNumber: 'UTR123456789' },
        String(user._id),
      ),
    ).rejects.toThrow(/already been submitted/i);

    // Reject UTR resets status to pending and unsets utrNumber
    const rejected = await verifyUtrPayment(
      paymentId,
      { status: 'rejected', notes: 'Invalid reference' },
      adminId,
    );
    expect(rejected.status).toBe('pending');
    expect(rejected.utrNumber).toBeUndefined();

    // Resubmit valid UTR and approve
    await submitUtrPayment(
      { invoiceId: String(invoice._id), utrNumber: 'UTR987654321' },
      String(user._id),
    );
    const approved = await verifyUtrPayment(paymentId, { status: 'paid' }, adminId);
    expect(approved.status).toBe('paid');

    // Cannot delete verified payment
    await expect(deletePayment(paymentId, adminId)).rejects.toThrow(/Void the payment instead/i);

    // Voiding paid payment marks it cancelled and reopens invoice
    await voidPayment(paymentId, 'Duplicate entry', adminId);
    const voided = await Payment.findById(paymentId).lean();
    expect(voided?.status).toBe('cancelled');
    const reopenedInv = await Invoice.findById(invoice._id).lean();
    expect(reopenedInv?.status).not.toBe('paid');
  });
});
