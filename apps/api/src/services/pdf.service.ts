import React from 'react';
import { renderToBuffer as reactPdfRenderToBuffer } from '@react-pdf/renderer';
import { InvoicePdf } from '../templates/InvoicePdf.js';
import { StatementPdf } from '../templates/StatementPdf.js';
import { PoliceVerificationPdf } from '../templates/PoliceVerificationPdf.js';

type RenderToBufferFn = (element: React.ReactElement) => Promise<Buffer>;

const renderToBuffer = reactPdfRenderToBuffer as unknown as RenderToBufferFn;

/**
 * Render an invoice PDF document to a Buffer.
 */
export async function renderInvoicePdf(
  invoice: Record<string, unknown>,
  appConfig: Record<string, unknown>,
): Promise<Buffer> {
  const Component = InvoicePdf as unknown as React.ComponentType<{
    invoice: Record<string, unknown>;
    appConfig: Record<string, unknown>;
  }>;
  return renderToBuffer(React.createElement(Component, { invoice, appConfig }));
}

/**
 * Render a tenant statement of account PDF document to a Buffer.
 */
export async function renderStatementPdf(
  statement: Record<string, unknown>,
  appConfig: Record<string, unknown>,
): Promise<Buffer> {
  const Component = StatementPdf as unknown as React.ComponentType<{
    statement: Record<string, unknown>;
    appConfig: Record<string, unknown>;
  }>;
  return renderToBuffer(React.createElement(Component, { statement, appConfig }));
}

/**
 * Render a tenant police verification PDF document to a Buffer.
 */
export async function renderPoliceVerificationPdf(
  props: Record<string, unknown>,
): Promise<Buffer> {
  const Component = PoliceVerificationPdf as unknown as React.ComponentType<Record<string, unknown>>;
  return renderToBuffer(React.createElement(Component, props));
}

/**
 * Build a standardized inline PDF HTTP response with no-cache headers.
 */
export function createPdfResponse(pdfBuffer: Buffer | Uint8Array, fileName: string): Response {
  const bytes = new Uint8Array(pdfBuffer.byteLength);
  bytes.set(pdfBuffer);
  return new Response(bytes, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${fileName}"`,
      'Cache-Control': 'no-cache, no-store, must-revalidate',
    },
  });
}
