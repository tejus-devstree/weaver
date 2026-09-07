import { describe, it, expect } from 'vitest';
import { integrationEnvLines } from '../src/integrations.ts';
import { parse } from '../src/parse.ts';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('./fixtures/crm-integrations.weave', import.meta.url), 'utf8');

describe('integrationEnvLines', () => {
  const lines = integrationEnvLines(parse(src));
  it('emits provider selection per capability', () => {
    expect(lines).toContain('EMAIL_PROVIDER=sendgrid');
    expect(lines).toContain('SMS_PROVIDER=twilio');
    expect(lines).toContain('STORAGE_PROVIDER=s3');
  });
  it('emits the provider-specific key placeholders', () => {
    expect(lines).toContain('SENDGRID_API_KEY=');
    expect(lines).toContain('EMAIL_FROM=');
    expect(lines).toContain('TWILIO_ACCOUNT_SID=');
    expect(lines).toContain('S3_BUCKET=');
  });
  it('does not emit keys for undeclared capabilities', () => {
    expect(lines.some((l) => l.startsWith('PUSH_PROVIDER'))).toBe(false);
    expect(lines.some((l) => l.startsWith('FIREBASE'))).toBe(false);
  });
});
