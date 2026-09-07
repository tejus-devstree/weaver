import { describe, it, expect } from 'vitest';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { initStarter, isStarter, inspectDir, type Run } from '../src/starter.ts';

const scratch = () => mkdtempSync(join(tmpdir(), 'weaver-starter-'));
const pkg = (dir: string, body: unknown) =>
  writeFileSync(join(dir, 'package.json'), JSON.stringify(body));

/** Records every command instead of running it, so no test touches the network. */
function recorder() {
  const calls: [string, string[], string | undefined][] = [];
  const run: Run = (cmd, args, opts) => { calls.push([cmd, args, opts?.cwd]); };
  return { calls, run };
}

describe('isStarter', () => {
  it('is true for a package.json with the starter name and add:service', () => {
    const dir = scratch();
    pkg(dir, { name: 'nest-crud-starter', scripts: { 'add:service': 'nest g ...' } });
    expect(isStarter(dir)).toBe(true);
  });

  it('is false without the add:service script apply shells out to', () => {
    const dir = scratch();
    pkg(dir, { name: 'nest-crud-starter', scripts: { build: 'nest build' } });
    expect(isStarter(dir)).toBe(false);
  });

  it('is false for another project and for a dir with no package.json', () => {
    const other = scratch();
    pkg(other, { name: 'something-else', scripts: { 'add:service': 'x' } });
    expect(isStarter(other)).toBe(false);
    expect(isStarter(scratch())).toBe(false);
  });
});

describe('inspectDir', () => {
  it('treats a missing and an empty directory alike', () => {
    expect(inspectDir(join(scratch(), 'nope'))).toBe('empty');
    expect(inspectDir(scratch())).toBe('empty');
  });

  it('separates a starter checkout from any other non-empty directory', () => {
    const starter = scratch();
    pkg(starter, { name: 'nest-crud-starter', scripts: { 'add:service': 'x' } });
    expect(inspectDir(starter)).toBe('starter');

    const other = scratch();
    mkdirSync(join(other, 'src'));
    expect(inspectDir(other)).toBe('other');
  });
});

describe('initStarter', () => {
  it('clones the ref, renames the remote to starter, then installs', () => {
    const { calls, run } = recorder();
    initStarter('/tmp/target', { repo: 'https://example.test/s.git', ref: 'main' }, run);
    expect(calls).toEqual([
      ['git', ['clone', '--branch', 'main', 'https://example.test/s.git', '/tmp/target'], undefined],
      ['git', ['-C', '/tmp/target', 'remote', 'rename', 'origin', 'starter'], undefined],
      ['pnpm', ['install'], '/tmp/target'],
    ]);
  });

  it('still renames the remote when install is skipped', () => {
    const { calls, run } = recorder();
    initStarter('/tmp/t', { repo: 'r', ref: 'f', install: false }, run);
    expect(calls.map((c) => c[0])).toEqual(['git', 'git']);
    expect(calls[1][1]).toEqual(['-C', '/tmp/t', 'remote', 'rename', 'origin', 'starter']);
  });

  it('defaults to the configured repo and ref', () => {
    const { calls, run } = recorder();
    initStarter('/tmp/t', { install: false }, run);
    expect(calls[0][1]).toEqual([
      'clone', '--branch', 'weaver-integrations',
      'https://github.com/tejus-devstree/nest-crud-starter.git', '/tmp/t',
    ]);
  });

  it('reports the repo, the ref and both overrides when the clone fails', () => {
    const run: Run = (cmd, args) => {
      if (args[0] === 'clone') throw Object.assign(new Error('exit 128'), { stderr: 'fatal: Remote branch nope not found' });
    };
    let msg = '';
    try { initStarter('/tmp/t', { repo: 'https://example.test/s.git', ref: 'nope' }, run); }
    catch (e) { msg = (e as Error).message; }

    expect(msg).toContain('https://example.test/s.git');
    expect(msg).toContain('nope');
    expect(msg).toContain('may not exist on that remote yet');
    expect(msg).toContain('--ref');
    expect(msg).toContain('WEAVER_STARTER_REF');
    expect(msg).toContain('--repo');
    expect(msg).toContain('WEAVER_STARTER_REPO');
    expect(msg).toContain('fatal: Remote branch nope not found');
  });

  it('does not fall back to another branch after a failed clone', () => {
    const calls: string[][] = [];
    const run: Run = (cmd, args) => { calls.push(args); throw new Error('boom'); };
    expect(() => initStarter('/tmp/t', { ref: 'nope' }, run)).toThrow();
    expect(calls).toHaveLength(1);
  });
});
