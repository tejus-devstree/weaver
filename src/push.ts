import { readFile, readdir } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';

export interface Artifact { name: string; kind: string; body: string; }

const EXT_KIND: Record<string, string> = {
  '.md': 'md',
  '.dbml': 'dbml',
  '.mmd': 'mermaid',
  '.flow': 'flow',
  '.json': 'json',
  '.weave': 'weave',
};

// discovery/raw/** and its questions.json are weave-discover's working scratch,
// not artifacts studio should keep; .run-id is local run state.
const SKIP = [/^discovery\/raw\//, /^discovery\/questions\.json$/, /^\.run-id$/];

/** Walk `<dir>/weave/**`, skipping scratch paths, keyed by ext -> kind. */
export async function collectArtifacts(dir: string): Promise<Artifact[]> {
  const root = join(dir, 'weave');
  const out: Artifact[] = [];
  async function walk(sub: string): Promise<void> {
    const abs = join(root, sub);
    const entries = await readdir(abs, { withFileTypes: true });
    for (const e of entries) {
      const rel = sub ? `${sub}/${e.name}` : e.name;
      if (e.isDirectory()) { await walk(rel); continue; }
      if (SKIP.some((re) => re.test(rel))) continue;
      const kind = EXT_KIND[extname(e.name)];
      if (!kind) continue;
      out.push({ name: rel, kind, body: await readFile(join(abs, e.name), 'utf8') });
    }
  }
  if (existsSync(root)) await walk('');
  return out;
}

export interface StudioEnv { url: string; token: string; project: string; }

const LINK_FILE = '.prompt-studio.json';

/** Walk up from `dir` for the MCP link file; return the first linked project id. */
function projectFromLink(dir: string): string | null {
  let cur = resolve(dir);
  for (;;) {
    const candidate = join(cur, LINK_FILE);
    if (existsSync(candidate)) {
      try {
        const parsed = JSON.parse(readFileSync(candidate, 'utf8'));
        const projects = Object.values(parsed.projects ?? {}) as { projectId?: string }[];
        return projects[0]?.projectId ?? null;
      } catch { return null; }
    }
    const parent = dirname(cur);
    if (parent === cur) return null;
    cur = parent;
  }
}

/** `prompt-studio-mcp login` stores tokens here; PROMPT_STUDIO_HOME overrides the dir. */
function tokenFromCredentials(): string | null {
  const dir = process.env.PROMPT_STUDIO_HOME ?? join(homedir(), '.prompt-studio');
  const path = join(dir, 'credentials.json');
  if (!existsSync(path)) return null;
  try {
    const parsed = JSON.parse(readFileSync(path, 'utf8'));
    return parsed.accessToken || null;
  } catch { return null; }
}

/** STUDIO_URL/STUDIO_TOKEN/STUDIO_PROJECT env wins; falls back to link file + stored creds. */
export function studioEnv(dir: string): StudioEnv | null {
  const url = process.env.STUDIO_URL;
  const token = process.env.STUDIO_TOKEN ?? tokenFromCredentials() ?? undefined;
  const project = process.env.STUDIO_PROJECT ?? projectFromLink(dir) ?? undefined;
  if (!url || !token || !project) return null;
  return { url, token, project };
}

export async function pushWeave(dir: string, env: StudioEnv): Promise<void> {
  const artifacts = await collectArtifacts(dir);
  for (const a of artifacts) {
    const res = await fetch(
      `${env.url}/api/v1/projects/${env.project}/discovery/artifacts/${a.name}`,
      {
        method: 'PUT',
        headers: { Authorization: `Bearer ${env.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: a.kind, body: a.body }),
      },
    );
    if (!res.ok) {
      if (res.status === 401) throw new Error('run `prompt-studio-mcp login` or set STUDIO_TOKEN');
      const json = await res.json().catch(() => ({}) as any);
      throw new Error(json?.message ?? `push failed: ${res.status} ${a.name}`);
    }
  }
}
