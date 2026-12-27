/**
 * The statutory-consent box for an Aadhaar/OVD upload used to start ticked, so
 * the server recorded "resident gave consent" before anyone pressed it. The box
 * must start empty and the upload must stay unreachable until it is ticked.
 *
 * This runner has no DOM, so the mount state is proved by rendering the
 * component to static markup, and "is it allowed once ticked" is proved through
 * the same predicate the button and the upload guard both call. The one thing
 * a DOM would add - an actual click on the box - is named as a limit in the
 * lane report.
 */
import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DocumentUpload, uploadBlocked } from './DocumentUpload';

const noop = () => undefined;

function renderUpload(docType: string): string {
  return renderToStaticMarkup(
    createElement(DocumentUpload, { tenantId: 'tenant-1', docType, onUploaded: noop }),
  );
}

/** The consent checkbox, as markup. */
function consentCheckbox(html: string): string {
  return html.match(/<input[^>]*type="checkbox"[^>]*>/)?.[0] ?? '';
}

/** The Upload button, found by the words on it. */
function uploadButton(html: string): string {
  const match = html.match(
    /<button[^>]*>(?:(?!<\/button>)[\s\S])*?Upload Document[\s\S]*?<\/button>/,
  );
  return match?.[0] ?? '';
}

// React renders a disabled control as `disabled=""`; the button classes carry
// `disabled:opacity-...` and `disabled:cursor-...`, which this cannot match.
const DISABLED_ATTR = /\sdisabled=""/;

describe('Aadhaar/OVD consent gate', () => {
  it('starts the consent box unchecked', () => {
    const box = consentCheckbox(renderUpload('aadhaar'));
    expect(box).toContain('type="checkbox"');
    expect(box).not.toContain('checked');
  });

  it('leaves the Upload button disabled until consent is ticked', () => {
    const button = uploadButton(renderUpload('aadhaar'));
    expect(button).toContain('Upload Document');
    expect(button).toMatch(DISABLED_ATTR);
  });

  it('keeps the photo upload enabled without a consent tick', () => {
    const button = uploadButton(renderUpload('photo'));
    expect(button).toContain('Upload Document');
    expect(button).not.toMatch(DISABLED_ATTR);
  });

  it('allows the upload the moment consent is given, and never for a photo', () => {
    expect(uploadBlocked(false, false)).toBe(true);
    expect(uploadBlocked(false, true)).toBe(false);
    expect(uploadBlocked(true, false)).toBe(false);
  });

  it('never stamps consent against a notice the person did not see', () => {
    // The box has to wait for the server's own words. Ticking against a local
    // fallback sentence would record a version whose text nobody read.
    expect(uploadBlocked(false, true, 'loading')).toBe(true);
    expect(uploadBlocked(false, true, 'failed')).toBe(true);
    expect(uploadBlocked(false, true, 'ready')).toBe(false);

    const html = renderUpload('aadhaar');
    expect(html).toContain('Loading the resident consent notice');
    expect(html).not.toContain('Aadhaar Act &amp; DPDP Act 2023');
    // A disabled box cannot be ticked, so no record can be made while loading.
    expect(consentCheckbox(html)).toMatch(DISABLED_ATTR);
  });

  it('records consent on the server instead of sending a flag with the upload', () => {
    const source = readFileSync(new URL('./DocumentUpload.tsx', import.meta.url), 'utf8');
    // The record is the resident's stored consent; a body flag could only
    // suggest a trust the client does not have.
    expect(source).not.toContain("formData.append('consentGiven'");
    expect(source).toContain('/documents/consent');
    expect(source).toContain('disabled={uploadBlocked(isPhoto, consentGiven, noticeState)}');
  });

  it('asks the server for the current notice and this resident state', () => {
    const source = readFileSync(new URL('./DocumentUpload.tsx', import.meta.url), 'utf8');
    // The page must show the words the record names, and a stamp from an older
    // notice must come back as "needs consent" - both read from the server.
    expect(source).toContain('tenants/${tenantId}/documents/consent');
    expect(source).toContain('noticeText');
  });

  it('tells the officer a legacy public photo must be uploaded again', () => {
    const html = renderToStaticMarkup(
      createElement(DocumentUpload, {
        tenantId: 'tenant-1',
        docType: 'photo',
        photoReuploadRequired: true,
        onUploaded: noop,
      }),
    );
    // Negative control: without this line the officer sees "no photo uploaded"
    // and the resident's public photo stays public.
    expect(html).toContain('old public format');
  });

  it('shows a private photo as a file on record with a signed view', () => {
    const html = renderToStaticMarkup(
      createElement(DocumentUpload, {
        tenantId: 'tenant-1',
        docType: 'photo',
        photoAvailable: true,
        onUploaded: noop,
      }),
    );
    // The card used to read "no photo uploaded" for a private photo, because its
    // row was gated on a URL that a private photo never carries.
    expect(html).toContain('Profile Photo');
    expect(html).toContain('View Secure');
    expect(html).not.toContain('No document uploaded yet');
  });

  it('offers no View for a legacy public photo, only a re-upload', () => {
    const html = renderToStaticMarkup(
      createElement(DocumentUpload, {
        tenantId: 'tenant-1',
        docType: 'photo',
        photoAvailable: true,
        photoReuploadRequired: true,
        onUploaded: noop,
      }),
    );
    // A dead link would teach the office to distrust the button.
    expect(html).not.toContain('View Secure');
    expect(html).toContain('Profile Photo (needs re-upload)');
  });
});
