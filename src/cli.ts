#!/usr/bin/env tsx
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse } from './parse.ts';
import { buildPlan } from './plan.ts';
import { emitDbml } from './emit-dbml.ts';
import { applyPlan, applyDocs } from './apply.ts';
import { writeIntegrationEnv } from './integrations.ts';
import { studioEnv, pushWeave } from './push.ts';

async function main() {
  const [cmd, file, targetDir] = process.argv.slice(2);
  if (!cmd) {
    console.error('usage: weaver <parse|dbml|apply|push> <file.weave> [targetDir]  |  weaver push <cloneDir>');
    process.exit(1);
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
    console.error('usage: weaver <parse|dbml|apply|push> <file.weave> [targetDir]  |  weaver push <cloneDir>');
    process.exit(1);
  }
  const text = await readFile(file, 'utf8');
  const project = parse(text);

  if (cmd === 'parse') { console.log(JSON.stringify(project, null, 2)); return; }
  if (cmd === 'dbml') { console.log(emitDbml(project)); return; }
  if (cmd === 'apply') {
    if (!targetDir) { console.error('apply needs <targetDir>'); process.exit(1); }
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
