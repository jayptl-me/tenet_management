import { describe, it, expect } from 'vitest';
import {
  createPdfResponse,
  renderInvoicePdf,
  renderPoliceVerificationPdf,
  renderStatementPdf,
} from '../services/pdf.service.js';

describe('pdf.service', () => {
  it('renders invoice PDF buffer with valid PDF header', async () => {
    const buffer = await renderInvoicePdf(
      {
        invoiceNumber: 'INV-202612-0001',
        month: '2026-12',
        status: 'sent',
        dueDate: new Date('2026-12-05').toISOString(),
        rentAmount: 9000,
        electricityAmount: 450,
        otherCharges: 0,
        totalAmount: 9450,
        lineItems: [
          { description: 'Room Rent', amount: 9000 },
          { description: 'Electricity Charges', amount: 450 },
        ],
        tenantId: {
          userId: { name: 'Test Resident', email: 'res@example.com', phone: '+919876543210' },
          roomId: { roomNumber: '101', floorId: { label: 'Floor 1', floorNumber: 1 } },
          bedId: 'A',
        },
      },
      {
        pgName: 'Tenet PG Living',
        upiId: 'tenet@upi',
        upiPayeeName: 'Tenet PG',
      },
    );

    expect(buffer).toBeInstanceOf(Buffer);
    expect(buffer.byteLength).toBeGreaterThan(100);
    expect(buffer.subarray(0, 5).toString('utf8')).toBe('%PDF-');
  });

  it('renders statement PDF buffer with valid PDF header', async () => {
    const buffer = await renderStatementPdf(
      {
        tenant: {
          userId: { name: 'Test Resident', email: 'res@example.com', phone: '+919876543210' },
          roomId: { roomNumber: '101', floorId: { label: 'Floor 1', floorNumber: 1 } },
          bedId: 'A',
        },
        stay: {
          moveInDate: new Date('2026-01-01').toISOString(),
          moveOutDate: null,
          isActive: true,
        },
        monthlyRent: 9000,
        depositPaid: 10000,
        invoices: [
          {
            invoiceNumber: 'INV-202612-0001',
            month: '2026-12',
            totalAmount: 9000,
            paidAmount: 9000,
            remaining: 0,
            status: 'paid',
          },
        ],
        payments: [
          {
            amount: 9000,
            method: 'upi',
            status: 'paid',
            paidAt: new Date('2026-12-03').toISOString(),
            month: '2026-12',
          },
        ],
        totals: {
          invoiced: 9000,
          paid: 9000,
          outstanding: 0,
          depositHeld: 10000,
        },
        generatedAt: new Date(),
      },
      {
        upiPayeeName: 'Tenet PG Living',
      },
    );

    expect(buffer).toBeInstanceOf(Buffer);
    expect(buffer.byteLength).toBeGreaterThan(100);
    expect(buffer.subarray(0, 5).toString('utf8')).toBe('%PDF-');
  });

  it('renders police verification PDF buffer with valid PDF header', async () => {
    const buffer = await renderPoliceVerificationPdf({
      tenant: {
        name: 'Test Resident',
        phone: '+919876543210',
        email: 'res@example.com',
        roomNumber: '101',
        floorLabel: 'Floor 1',
        bedId: 'A',
        moveInDate: new Date('2026-01-01').toISOString(),
        monthlyRent: 9000,
        depositPaid: 10000,
      },
      pg: {
        name: 'Tenet PG Living',
        address: '12th Main Road, Bengaluru',
        phone: '+919876543210',
        email: 'admin@tenetpg.com',
        ownerName: 'Property Manager',
        policeStation: 'Indiranagar Police Station',
      },
      documentInfo: {
        type: 'aadhaar',
        numberMasked: 'XXXX-XXXX-1234',
        isVerified: true,
      },
    });

    expect(buffer).toBeInstanceOf(Buffer);
    expect(buffer.byteLength).toBeGreaterThan(100);
    expect(buffer.subarray(0, 5).toString('utf8')).toBe('%PDF-');
  });

  it('builds standardized inline PDF response headers', async () => {
    const sample = Buffer.from('%PDF-1.4\n%test\n');
    const res = createPdfResponse(sample, 'invoice-123.pdf');

    expect(res.headers.get('Content-Type')).toBe('application/pdf');
    expect(res.headers.get('Content-Disposition')).toBe('inline; filename="invoice-123.pdf"');
    expect(res.headers.get('Cache-Control')).toBe('no-cache, no-store, must-revalidate');
    const arrayBuf = await res.arrayBuffer();
    expect(Buffer.from(arrayBuf).toString('utf8')).toBe('%PDF-1.4\n%test\n');
  });
});
