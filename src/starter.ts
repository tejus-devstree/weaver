import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export const STARTER_REPO =
  process.env.WEAVER_STARTER_REPO ?? 'https://github.com/tejus-devstree/nest-crud-starter.git';
export const STARTER_REF = process.env.WEAVER_STARTER_REF ?? 'weaver-integrations';

/** Injectable command runner — the unit tests pass a fake so they never touch the network. */
export type Run = (cmd: string, args: string[], opts?: { cwd?: string }) => void;

const execRun: Run = (cmd, args, opts) => {
  // stderr is piped (not inherited) so a clone failure can be quoted back at the user.
  execFileSync(cmd, args, { stdio: ['ignore', 'inherit', 'pipe'], encoding: 'utf8', ...opts });
};

/**
 * A nest-crud-starter checkout, identified by the one thing `apply` actually needs:
 * the `add:service` script it shells out to.
 */
export function isStarter(dir: string): boolean {
  try {
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
    return pkg.name === 'nest-crud-starter' && Boolean(pkg.scripts?.['add:service']);
  } catch {
    return false;
  }
}

/** 'empty' also covers "does not exist" — both are fine to clone into. */
export function inspectDir(dir: string): 'empty' | 'starter' | 'other' {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return 'empty';
    throw e;
  }
  if (entries.length === 0) return 'empty';
  return isStarter(dir) ? 'starter' : 'other';
}

export const notStarterMessage = (dir: string) =>
  `${dir} is not empty and is not a nest-crud-starter checkout.\n` +
  `Expected ${join(dir, 'package.json')} with name "nest-crud-starter" and a "add:service" script ` +
  `(that script is what apply runs to generate each table).\n` +
  `Point at an empty or non-existent directory to have weaver clone the starter for you.`;

const cloneFailureMessage = (repo: string, ref: string, stderr: string) =>
  `git clone --branch ${ref} ${repo} failed.\n` +
  `The ref "${ref}" may not exist on that remote yet — weaver does not fall back to another branch.\n` +
  `Choose one with --ref <ref> (or WEAVER_STARTER_REF), or a different template with --repo <url> (or WEAVER_STARTER_REPO).` +
  (stderr ? `\ngit said: ${stderr}` : '');

/**
 * Clone the starter into `dir` and keep it pullable: the remote is renamed to
 * `starter`, so a project picks up later generator fixes with `git pull starter <ref>`
 * instead of hand-copying them.
 */
export function initStarter(
  dir: string,
  opts: { repo?: string; ref?: string; install?: boolean } = {},
  run: Run = execRun,
): void {
  const repo = opts.repo ?? STARTER_REPO;
  const ref = opts.ref ?? STARTER_REF;
  try {
    run('git', ['clone', '--branch', ref, repo, dir]);
  } catch (e) {
    const stderr = String((e as { stderr?: unknown }).stderr ?? '').trim();
    throw new Error(cloneFailureMessage(repo, ref, stderr));
  }
  run('git', ['-C', dir, 'remote', 'rename', 'origin', 'starter']);
  if (opts.install !== false) run('pnpm', ['install'], { cwd: dir });
}
