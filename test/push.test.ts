import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { collectArtifacts, studioEnv, pushWeave } from '../src/push.ts';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

function writeWeave(dir: string) {
  const weave = join(dir, 'weave');
  mkdirSync(weave, { recursive: true });
  writeFileSync(join(weave, 'schema.dbml'), 'Table deal {}\n');
  writeFileSync(join(weave, 'schema.flow'), 'data {}\n');
  writeFileSync(join(weave, 'docs.json'), '{}\n');
  writeFileSync(join(weave, 'project.weave'), 'project crm\n');
  writeFileSync(join(weave, '.run-id'), 'abc123\n');
  mkdirSync(join(weave, 'discovery', 'raw'), { recursive: true });
  writeFileSync(join(weave, 'discovery', 'issues.md'), '# issues\n');
  writeFileSync(join(weave, 'discovery', 'raw', 'notes.txt'), 'scratch\n');
  writeFileSync(join(weave, 'discovery', 'raw', 'notes.md'), '# scratch\n');
  writeFileSync(join(weave, 'discovery', 'questions.json'), '[]\n');
}

describe('collectArtifacts', () => {
  const dir = mkdtempSync(join(tmpdir(), 'weave-push-'));
  writeWeave(dir);
  const artifacts = collectArtifacts(dir);

  it('collects known-extension files under weave/ with their kind', async () => {
    const a = await artifacts;
    const byName = new Map(a.map((x) => [x.name, x]));
    expect(byName.get('schema.dbml')).toMatchObject({ kind: 'dbml' });
    expect(byName.get('schema.flow')).toMatchObject({ kind: 'flow' });
    expect(byName.get('docs.json')).toMatchObject({ kind: 'json' });
    expect(byName.get('discovery/issues.md')).toMatchObject({ kind: 'md' });
    expect(byName.get('project.weave')).toMatchObject({ kind: 'weave' });
  });
  it('skips discovery/raw/, discovery/questions.json and .run-id', async () => {
    const names = (await artifacts).map((x) => x.name);
    expect(names).not.toContain('discovery/raw/notes.txt');
    expect(names).not.toContain('discovery/raw/notes.md');
    expect(names).not.toContain('discovery/questions.json');
    expect(names).not.toContain('.run-id');
  });
});

describe('pushWeave', () => {
  const dir = mkdtempSync(join(tmpdir(), 'weave-push-'));
  writeWeave(dir);

  it('PUTs each artifact with the studio URL, auth header and JSON body', async () => {
    const calls: any[] = [];
    const fetchMock = vi.fn(async (url: string, init: any) => {
      calls.push({ url, init });
      return { ok: true, status: 200, json: async () => ({ success: true, message: 'ok', data: null }) };
    });
    vi.stubGlobal('fetch', fetchMock);
    try {
      await pushWeave(dir, { url: 'https://studio.example', token: 'tok123', project: 'proj1' });
    } finally {
      vi.unstubAllGlobals();
    }

    expect(calls.length).toBe(5); // dbml, flow, json, weave, discovery/issues.md (raw/questions/.run-id skipped)
    const dbmlCall = calls.find((c) => c.url.endsWith('/discovery/artifacts/schema.dbml'));
    expect(dbmlCall.url).toBe('https://studio.example/api/v1/projects/proj1/discovery/artifacts/schema.dbml');
    expect(dbmlCall.init.method).toBe('PUT');
    expect(dbmlCall.init.headers.Authorization).toBe('Bearer tok123');
    expect(JSON.parse(dbmlCall.init.body)).toEqual({ kind: 'dbml', body: 'Table deal {}\n' });
  });

  it('throws the API-wrapped message on a non-2xx response', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: false,
      status: 400,
      json: async () => ({ success: false, message: 'bad artifact name', data: null }),
    })));
    try {
      await expect(pushWeave(dir, { url: 'https://studio.example', token: 't', project: 'p' }))
        .rejects.toThrow('bad artifact name');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('gives a friendly message on 401', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 401, json: async () => ({}) })));
    try {
      await expect(pushWeave(dir, { url: 'https://studio.example', token: 'bad', project: 'p' }))
        .rejects.toThrow(/prompt-studio-mcp login|STUDIO_TOKEN/);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('studioEnv', () => {
  const origEnv = { ...process.env };
  let dir: string;
  let credHome: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'weave-env-'));
    credHome = mkdtempSync(join(tmpdir(), 'weave-cred-'));
    delete process.env.STUDIO_URL;
    delete process.env.STUDIO_TOKEN;
    delete process.env.STUDIO_PROJECT;
    process.env.PROMPT_STUDIO_HOME = credHome;
  });

  afterEach(() => {
    process.env = { ...origEnv };
    rmSync(dir, { recursive: true, force: true });
    rmSync(credHome, { recursive: true, force: true });
  });

  it('returns null when STUDIO_URL is unset even with fallbacks available', () => {
    expect(studioEnv(dir)).toBeNull();
  });

  it('falls back to .prompt-studio.json (nearest, walking up) and credentials.json', () => {
    process.env.STUDIO_URL = 'https://studio.example';
    writeFileSync(
      join(dir, '.prompt-studio.json'),
      JSON.stringify({ projects: { proj1: { projectId: 'proj1', projectName: 'CRM', flowFile: 'weave/schema.flow' } } }),
    );
    writeFileSync(join(credHome, 'credentials.json'), JSON.stringify({ accessToken: 'stored-token' }));
    const nested = join(dir, 'sub', 'dir');
    mkdirSync(nested, { recursive: true });

    expect(studioEnv(nested)).toEqual({ url: 'https://studio.example', token: 'stored-token', project: 'proj1' });
  });

  it('prefers env vars over the link file and stored credentials', () => {
    process.env.STUDIO_URL = 'https://studio.example';
    process.env.STUDIO_TOKEN = 'env-token';
    process.env.STUDIO_PROJECT = 'env-project';
    writeFileSync(
      join(dir, '.prompt-studio.json'),
      JSON.stringify({ projects: { proj1: { projectId: 'proj1' } } }),
    );
    writeFileSync(join(credHome, 'credentials.json'), JSON.stringify({ accessToken: 'stored-token' }));

    expect(studioEnv(dir)).toEqual({ url: 'https://studio.example', token: 'env-token', project: 'env-project' });
  });
});
