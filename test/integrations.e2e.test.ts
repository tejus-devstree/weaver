import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, cpSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const STARTER = join(process.env.HOME ?? '', 'Desktop/Projects/nest-crud-starter');
// require the integrations module to be present in the starter working tree
const hasIntegrations = existsSync(join(STARTER, 'src/common/integrations/integrations.module.ts'));
const run = hasIntegrations ? describe : describe.skip;

run('e2e: integrations activation', () => {
  it('writes .env provider selections and the project type-checks', () => {
    const work = mkdtempSync(join(tmpdir(), 'weaver-int-'));
    const target = join(work, 'app');
    cpSync(STARTER, target, { recursive: true, filter: (s) => !s.includes('node_modules') && !s.includes('/.git') });
    execFileSync('pnpm', ['install'], { cwd: target, stdio: 'inherit' });

    const fixture = new URL('./fixtures/crm-integrations.weave', import.meta.url).pathname;
    execFileSync('pnpm', ['weaver', 'apply', fixture, target], { cwd: process.cwd(), stdio: 'inherit' });

    const env = readFileSync(join(target, '.env'), 'utf8');
    expect(env).toContain('EMAIL_PROVIDER=sendgrid');
    expect(env).toContain('SMS_PROVIDER=twilio');
    expect(env).toContain('STORAGE_PROVIDER=s3');

    execFileSync('pnpm', ['exec', 'tsc', '--noEmit'], { cwd: target, stdio: 'inherit' });
  }, 300_000);
});
