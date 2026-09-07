import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// A table-less project so `apply` runs no codegen — this is about what happens
// after the apply, not about the apply. The dir carries just enough of a starter
// package.json to satisfy apply's `isStarter` check so nothing gets cloned.
describe('weaver apply auto-push', () => {
  it('warns and still exits 0 when the studio push fails', () => {
    const dir = mkdtempSync(join(tmpdir(), 'weaver-cli-'));
    writeFileSync(join(dir, 'tiny.weave'), 'project tiny {\n  db postgres\n}\n');
    writeFileSync(
      join(dir, 'package.json'),
      JSON.stringify({ name: 'nest-crud-starter', scripts: { 'add:service': 'true' } }),
    );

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
