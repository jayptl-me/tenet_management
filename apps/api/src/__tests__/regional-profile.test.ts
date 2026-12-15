import { describe, it, expect, beforeEach } from 'vitest';
import { Hono } from 'hono';
import { REGIONAL_PRESETS } from '@pg/types';
import { User } from '../models/user.js';
import { AppConfig } from '../models/appConfig.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { Invoice } from '../models/invoice.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import appConfigRoutes from '../routes/appConfig.js';
import enquiryRoutes from '../routes/enquiries.js';
import tenantRoutes from '../routes/tenants.js';
import paymentRoutes from '../routes/payments.js';
import { getPaymentInstructions } from '../lib/upi.js';
import { formatInvoiceShareText } from '../lib/whatsapp.js';

function buildApp() {
  const app = new Hono();
  app.onError(globalErrorHandler);
  app.route('/app-config', appConfigRoutes);
  app.route('/enquiries', enquiryRoutes);
  app.route('/tenants', tenantRoutes);
  app.route('/payments', paymentRoutes);
  return app;
}

const app = buildApp();
let adminToken: string;

async function req(method: string, path: string, body?: unknown, token?: string) {
  const headers: Record<string, string> = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  return app.request(path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe('Regional Profiles, Formatters & Pluggable Payment Rails', () => {
  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      AppConfig.deleteMany({}),
      Floor.deleteMany({}),
      Room.deleteMany({}),
      Tenant.deleteMany({}),
      Invoice.deleteMany({}),
    ]);

    const admin = await User.create({
      name: 'Admin User',
      email: 'admin@regional.test',
      phone: '+919876543210',
      passwordHash: 'hashed-password',
      role: 'admin',
      isActive: true,
    });
    adminToken = await signAccessToken({
      sub: String(admin._id),
      role: 'admin',
      email: admin.email,
    });
  });

  it('defaults to IN profile and strips sensitive tax, UPI, and bank fields from public GET /app-config', async () => {
    await AppConfig.create({
      pgName: 'Test Property',
      phone: '+919876543210',
      email: 'ops@regional.test',
      address: {
        line1: '10 MG Road',
        city: 'Bengaluru',
        state: 'Karnataka',
        pincode: '560001',
      },
      roomPricing: {
        sharing2: 8000,
        sharing3: 6500,
        sharing4: 5000,
      },
      gstNumber: '29ABCDE1234F1Z5',
      panNumber: 'ABCDE1234F',
      upiId: 'secret@okaxis',
      upiPayeeName: 'Secret Payee',
      paymentRail: {
        type: 'bank_transfer',
        upiEnabled: false,
        bankAccountName: 'Property LLC',
        bankName: 'Metro Bank',
        bankAccountNumber: '9988776655',
        bankRoutingCode: '021000021',
        bankRoutingLabel: 'Routing No.',
        bankIban: 'GB29NWBK60161331926819',
        paymentInstructions: 'Include invoice number',
      },
    });

    const pubRes = await req('GET', '/app-config');
    expect(pubRes.status).toBe(200);
    const pubBody = (await pubRes.json()) as { data: Record<string, unknown> };
    expect((pubBody.data.regional as { countryCode: string; currency: string }).countryCode).toBe(
      'IN',
    );
    expect((pubBody.data.regional as { currency: string }).currency).toBe('INR');
    expect(pubBody.data.gstNumber).toBeUndefined();
    expect(pubBody.data.panNumber).toBeUndefined();
    expect(pubBody.data.upiId).toBeUndefined();
    expect(pubBody.data.upiPayeeName).toBeUndefined();
    const pubRail = pubBody.data.paymentRail as Record<string, unknown>;
    expect(pubRail.type).toBe('bank_transfer');
    expect(pubRail.upiEnabled).toBe(false);
    expect(pubRail.bankAccountNumber).toBeUndefined();
    expect(pubRail.bankRoutingCode).toBeUndefined();
    expect(pubRail.bankIban).toBeUndefined();

    const adminRes = await req('GET', '/app-config', undefined, adminToken);
    expect(adminRes.status).toBe(200);
    const adminBody = (await adminRes.json()) as { data: Record<string, unknown> };
    expect(adminBody.data.gstNumber).toBe('29ABCDE1234F1Z5');
    expect((adminBody.data.paymentRail as Record<string, unknown>).bankAccountNumber).toBe(
      '9988776655',
    );
  });

  it('rejects invalid BCP-47 locale, invalid ISO currency, and invalid regex in PUT /app-config', async () => {
    const badLocale = await req(
      'PUT',
      '/app-config',
      { regional: { locale: 'not_a_real_locale_12345' } },
      adminToken,
    );
    expect(badLocale.status).toBe(400);

    const badCurrency = await req(
      'PUT',
      '/app-config',
      { regional: { currency: 'ZZ9' } },
      adminToken,
    );
    expect(badCurrency.status).toBe(400);

    const badRegex = await req(
      'PUT',
      '/app-config',
      { regional: { postalCodePattern: '[unclosed' } },
      adminToken,
    );
    expect(badRegex.status).toBe(400);

    const badDocDefault = await req(
      'PUT',
      '/app-config',
      {
        regional: {
          allowedIdentityDocTypes: ['passport'],
          defaultIdentityDocType: 'aadhaar',
        },
      },
      adminToken,
    );
    expect(badDocDefault.status).toBe(400);
  });

  it('supports US profile: validates +1 phones, ZIP codes, USD formatting, and bank transfer rail', async () => {
    const putRes = await req(
      'PUT',
      '/app-config',
      {
        pgName: 'Mission Loft SF',
        phone: '+14155550199',
        address: {
          line1: '100 Market St',
          city: 'San Francisco',
          state: 'CA',
          pincode: '94107',
        },
        regional: REGIONAL_PRESETS.US,
        paymentRail: {
          type: 'bank_transfer',
          upiEnabled: false,
          bankAccountName: 'Mission Loft LLC',
          bankName: 'Pacific Bank',
          bankAccountNumber: '123456789',
          bankRoutingCode: '021000021',
          bankRoutingLabel: 'Routing No.',
          paymentInstructions: 'Include invoice ID in ACH memo',
        },
      },
      adminToken,
    );
    expect(putRes.status).toBe(200);

    // Reject invalid US ZIP code
    const badZip = await req(
      'PUT',
      '/app-config',
      {
        address: {
          line1: '100 Market St',
          city: 'San Francisco',
          state: 'CA',
          pincode: 'INVALID',
        },
      },
      adminToken,
    );
    expect(badZip.status).toBe(400);

    // Create enquiry with US phone
    const enqRes = await req('POST', '/enquiries', {
      name: 'Jordan Lee',
      phone: '4155550144',
      preferredSharing: '2',
      message: 'Looking for a room',
    });
    expect(enqRes.status).toBe(201);
    const enqBody = (await enqRes.json()) as { data: { phone: string } };
    expect(enqBody.data.phone).toBe('+14155550144');

    // Create tenant, room, invoice and verify QR endpoint disables UPI and returns bank transfer instructions
    const floor = await Floor.create({ floorNumber: 1, label: 'Floor 1', totalRooms: 4 });
    const room = await Room.create({
      floorId: floor._id,
      roomNumber: '101',
      sharingType: 2,
      monthlyRent: 1500,
      beds: [
        { bedId: 'A', isOccupied: false },
        { bedId: 'B', isOccupied: false },
      ],
    });

    const tenantRes = await req(
      'POST',
      '/tenants',
      {
        name: 'Alex Morgan',
        email: 'alex@missionloft.test',
        phone: '+14155550122',
        roomId: String(room._id),
        bedId: 'A',
        moveInDate: '2026-12-01T00:00:00.000Z',
        monthlyRent: 1500,
        depositPaid: 1500,
      },
      adminToken,
    );
    expect(tenantRes.status).toBe(201);
    const tenantBody = (await tenantRes.json()) as { data: { _id?: string; id?: string } };
    const tenantId = tenantBody.data._id ?? tenantBody.data.id;

    const invoice = await Invoice.create({
      tenantId,
      invoiceNumber: 'INV-202612-001',
      month: '2026-12',
      rentAmount: 1500,
      electricityAmount: 0,
      otherCharges: 0,
      totalAmount: 1500,
      status: 'sent',
      dueDate: new Date('2026-12-05T00:00:00Z'),
      lineItems: [{ description: 'Monthly Rent', amount: 1500, type: 'rent' }],
    });

    const qrRes = await req(
      'GET',
      `/payments/qr-code?invoiceId=${String(invoice._id)}`,
      undefined,
      adminToken,
    );
    expect(qrRes.status).toBe(200);
    const qrBody = (await qrRes.json()) as { data: Record<string, unknown> };
    expect(qrBody.data.railType).toBe('bank_transfer');
    expect(qrBody.data.upiEnabled).toBe(false);
    expect(qrBody.data.qrDataUrl).toBeNull();
    expect(qrBody.data.upiDeepLink).toBeNull();
    expect(String(qrBody.data.shareText)).toContain('$1,500');
    expect(String(qrBody.data.shareText)).not.toContain('₹');
    expect(String(qrBody.data.shareText)).not.toContain('UPI');
  });

  it('builds payment_link instructions without UPI QR or deep link', async () => {
    const instructions = await getPaymentInstructions({
      amount: 950,
      invoiceNumber: 'INV-202612-0002',
      config: {
        pgName: 'Camden House',
        regional: REGIONAL_PRESETS.GB,
        paymentRail: {
          type: 'payment_link',
          upiEnabled: false,
          paymentLinkUrl: 'https://pay.camdenhouse.uk/inv',
        },
      },
    });

    expect(instructions.railType).toBe('payment_link');
    expect(instructions.upiEnabled).toBe(false);
    expect(instructions.qrDataUrl).toBeNull();
    expect(instructions.upiDeepLink).toBeNull();
    expect(instructions.paymentLinkUrl).toBe('https://pay.camdenhouse.uk/inv');

    const text = formatInvoiceShareText({
      tenantName: 'Sam Patel',
      roomNumber: '202',
      month: '2026-12',
      totalAmount: 950,
      invoiceNumber: 'INV-202612-0002',
      paymentInstructions: instructions.instructionsText,
      regional: REGIONAL_PRESETS.GB,
    });
    expect(text).toContain('£950');
    expect(text).toContain('https://pay.camdenhouse.uk/inv');
    expect(text).not.toContain('₹');
  });

  it('resets base regional fields to new preset defaults on partial preset switch', async () => {
    // Seed an existing IN config
    const initRes = await req(
      'PUT',
      '/app-config',
      {
        pgName: 'Bengaluru Residency',
        regional: REGIONAL_PRESETS.IN,
      },
      adminToken,
    );
    expect(initRes.status).toBe(200);

    // Partial preset switch: only pass { preset: 'US' }
    const switchRes = await req(
      'PUT',
      '/app-config',
      {
        regional: { preset: 'US' },
      },
      adminToken,
    );
    expect(switchRes.status).toBe(200);
    const switchBody = (await switchRes.json()) as {
      data: { regional: typeof REGIONAL_PRESETS.US };
    };
    expect(switchBody.data.regional).toEqual(REGIONAL_PRESETS.US);

    // Same-preset partial update preserves existing custom overrides
    const customRes = await req(
      'PUT',
      '/app-config',
      {
        regional: { preset: 'US', postalCodeLabel: 'US ZIP' },
      },
      adminToken,
    );
    expect(customRes.status).toBe(200);

    const followUpRes = await req(
      'PUT',
      '/app-config',
      {
        regional: { currency: 'CAD' },
      },
      adminToken,
    );
    expect(followUpRes.status).toBe(200);
    const followUpBody = (await followUpRes.json()) as {
      data: { regional: typeof REGIONAL_PRESETS.US };
    };
    expect(followUpBody.data.regional.preset).toBe('US');
    expect(followUpBody.data.regional.countryCode).toBe('US');
    expect(followUpBody.data.regional.currency).toBe('CAD');
    expect(followUpBody.data.regional.postalCodeLabel).toBe('US ZIP');
  });
});
