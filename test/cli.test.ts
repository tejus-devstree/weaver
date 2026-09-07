import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// A table-less project so `apply` does no codegen and needs no starter repo —
// this is about what happens after the apply, not about the apply.
describe('weaver apply auto-push', () => {
  it('warns and still exits 0 when the studio push fails', () => {
    const dir = mkdtempSync(join(tmpdir(), 'weaver-cli-'));
    writeFileSync(join(dir, 'tiny.weave'), 'project tiny {\n  db postgres\n}\n');

    const run = spawnSync(
      'node_modules/.bin/tsx',
      ['src/cli.ts', 'apply', join(dir, 'tiny.weave'), dir],
      {
        cwd: new URL('..', import.meta.url).pathname,
        encoding: 'utf8',
        // port 9 (discard) is closed everywhere, so the PUT cannot succeed
        env: { ...process.env, STUDIO_URL: 'http://127.0.0.1:9', STUDIO_TOKEN: 't', STUDIO_PROJECT: 'p' },
      },
    );

    expect(run.status).toBe(0);
    expect(run.stdout).toContain('applied.');
    expect(run.stderr).toMatch(/push to prompt-studio failed .* re-run `weaver push/);
  });
});
