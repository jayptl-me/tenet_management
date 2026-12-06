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

  it('records consent on the server instead of sending a flag with the upload', () => {
    const source = readFileSync(new URL('./DocumentUpload.tsx', import.meta.url), 'utf8');
    // The record is the resident's stored consent; a body flag could only
    // suggest a trust the client does not have.
    expect(source).not.toContain("formData.append('consentGiven'");
    expect(source).toContain('/documents/consent');
    expect(source).toContain('disabled={uploadBlocked(isPhoto, consentGiven)}');
  });
});
