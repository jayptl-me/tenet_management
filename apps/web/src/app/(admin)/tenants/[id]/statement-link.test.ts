import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const SOURCE = readFileSync(join(__dirname, 'page.tsx'), 'utf8');

describe('tenant detail statement link reissue and checkout helper copy', () => {
  it('calls POST tenants/:id/statement-link from Reissue statement link', () => {
    expect(SOURCE).toContain('Reissue statement link');
    expect(SOURCE).toContain('.post(`tenants/${tenant._id}/statement-link`)');
  });

  it('renders expiresInDays, recipientsSent, recipientsFallback, statementUrl, and Copy link', () => {
    expect(SOURCE).toContain('statementLinkResult.expiresInDays');
    expect(SOURCE).toContain('statementLinkResult.recipientsSent');
    expect(SOURCE).toContain('statementLinkResult.recipientsFallback');
    expect(SOURCE).toContain('statementLinkResult.statementUrl');
    expect(SOURCE).toContain('Copy link');
    expect(SOURCE).toContain('copyToClipboard(statementLinkResult.statementUrl)');
  });

  it('replaces stale checkout helper text with notification and 30-day statement link copy', () => {
    expect(SOURCE).not.toContain('the office sends no notification: the resident is not told');
    expect(SOURCE).not.toContain('The resident is not notified.');
    expect(SOURCE).toContain('emails a 30-day statement download');
    expect(SOURCE).toContain('notifies the resident and linked guardians');
  });
});
