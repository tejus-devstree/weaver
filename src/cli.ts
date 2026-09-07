#!/usr/bin/env tsx
import { readFile } from 'node:fs/promises';
import { parse } from './parse.ts';
import { buildPlan } from './plan.ts';
import { emitDbml } from './emit-dbml.ts';
import { applyPlan, applyDocs } from './apply.ts';
import { writeIntegrationEnv } from './integrations.ts';
import { studioEnv, pushWeave } from './push.ts';
import { initStarter, inspectDir, notStarterMessage, STARTER_REF, STARTER_REPO } from './starter.ts';

const USAGE =
  'usage: weaver <parse|dbml|apply> <file.weave> [targetDir]\n' +
  '       weaver init [dir] [--ref <ref>] [--repo <url>] [--no-install]\n' +
  '       weaver push <cloneDir>';

function parseInitArgs(argv: string[]) {
  let dir: string | undefined;
  let ref: string | undefined;
  let repo: string | undefined;
  let install = true;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--ref' || a === '--repo') {
      const v = argv[++i];
      // a flagged-but-empty ref must not silently become the default one
      if (!v || v.startsWith('--')) throw new Error(`${a} needs a value\n${USAGE}`);
      if (a === '--ref') ref = v; else repo = v;
    }
    else if (a === '--no-install') install = false;
    else if (a.startsWith('--')) throw new Error(`unknown option: ${a}\n${USAGE}`);
    else if (dir === undefined) dir = a;
    else throw new Error(`unexpected argument: ${a}\n${USAGE}`);
  }
  return { dir: dir ?? '.', ref, repo, install };
}

async function main() {
  const [cmd, file, targetDir] = process.argv.slice(2);
  if (!cmd) {
    console.error(USAGE);
    process.exit(1);
  }
  if (cmd === 'init') {
    const { dir, ref, repo, install } = parseInitArgs(process.argv.slice(3));
    const state = inspectDir(dir);
    if (state === 'starter') {
      console.log(`${dir} is already a nest-crud-starter checkout — nothing to do.`);
      return;
    }
    if (state === 'other') { console.error(notStarterMessage(dir)); process.exit(1); }
    initStarter(dir, { ref, repo, install });
    console.log(`cloned ${repo ?? STARTER_REPO} (${ref ?? STARTER_REF}) into ${dir}; remote is \`starter\`.`);
    if (!install) console.log(`run \`pnpm install\` in ${dir} before \`weaver apply\`.`);
    return;
  }
  if (cmd === 'push') {
    const cloneDir = file;
    if (!cloneDir) { console.error('push needs <cloneDir>'); process.exit(1); }
    const env = studioEnv(cloneDir);
    if (!env) {
      console.error('STUDIO_URL/STUDIO_TOKEN/STUDIO_PROJECT not resolved — set env or run `prompt-studio-mcp login` with a linked .prompt-studio.json');
      process.exit(1);
    }
    await pushWeave(cloneDir, env);
    console.log('pushed weave/ to prompt-studio.');
    return;
  }
  if (!file) {
    console.error(USAGE);
    process.exit(1);
  }
  const text = await readFile(file, 'utf8');
  const project = parse(text);

  if (cmd === 'parse') { console.log(JSON.stringify(project, null, 2)); return; }
  if (cmd === 'dbml') { console.log(emitDbml(project)); return; }
  if (cmd === 'apply') {
    if (!targetDir) { console.error('apply needs <targetDir>'); process.exit(1); }
    const state = inspectDir(targetDir);
    if (state === 'other') { console.error(notStarterMessage(targetDir)); process.exit(1); }
    if (state === 'empty') {
      console.log(`${targetDir} is empty or missing — cloning the nest-crud-starter (${STARTER_REF}) into it first.`);
      initStarter(targetDir);
    }
    await applyDocs(targetDir, project);
    await applyPlan(buildPlan(project), targetDir);
    await writeIntegrationEnv(targetDir, project);
    const flowNames = project.flows.map((f) => f.name);
    console.log('CRUD + integrations generated. Docs written to weave/.');
    if (flowNames.length) console.log(`flows to implement with AI (see weave/project.weave): ${flowNames.join(', ')}`);
    console.log('applied. run `pnpm migration:generate` in the target when your DB is up.');
    const env = studioEnv(targetDir);
    // The apply already succeeded on disk; a studio that is down, unreachable or
    // holding a stale token must not turn that into a failed run.
    if (env) {
      try {
        await pushWeave(targetDir, env);
        console.log('pushed weave/ to prompt-studio.');
      } catch (e) {
        console.warn(`push to prompt-studio failed (${(e as Error).message ?? e}) — apply is done; re-run \`weaver push ${targetDir}\`.`);
      }
    }
    return;
  }
  console.error(`unknown command: ${cmd}`); process.exit(1);
}
main().catch((e) => { console.error(e.message ?? e); process.exit(1); });
