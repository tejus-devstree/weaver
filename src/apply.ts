import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import type { Relation, Project } from './ast.ts';
import type { BuildPlan } from './plan.ts';
import { fkColumn, snake } from './fields.ts';
import { emitDbml } from './emit-dbml.ts';
import { emitFlowData } from './emit-flow.ts';
import { emitFlowMermaid, emitIntegrationsMermaid } from './emit-mermaid.ts';
import { classifyFlow } from './complexity.ts';
import { parseFlow } from './flow.ts';

const kebabName = (s: string) => snake(s).replace(/_/g, '-');

const exec = promisify(execFile);

function dtoFile(targetDir: string, table: string): string {
  const k = kebabName(table);
  // machine-owned CRUD DTOs live under src/generated (regenerated every apply)
  return join(targetDir, 'src', 'generated', k, 'dto', `create-${k}.dto.ts`);
}

function entityFile(targetDir: string, table: string): string {
  return join(targetDir, 'src', 'database', 'entities', `${kebabName(table)}.entity.ts`);
}

/** Ensure `names` are present in the `from 'typeorm'` import; return updated source. */
function ensureTypeormImports(src: string, names: string[]): string {
  const re = /import \{([^}]*)\} from 'typeorm';/;
  const m = src.match(re);
  if (!m) return `import { ${names.join(', ')} } from 'typeorm';\n` + src;
  const have = new Set(m[1].split(',').map((s) => s.trim()).filter(Boolean));
  for (const n of names) have.add(n);
  return src.replace(re, `import { ${[...have].sort().join(', ')} } from 'typeorm';`);
}

function ensureEntityImport(src: string, target: string): string {
  const line = `import { ${target} } from './${kebabName(target)}.entity';`;
  if (src.includes(line)) return src;
  // insert after the BaseEntity import (keeps entity imports grouped near the top)
  const anchor = /import \{ BaseEntity \} from '[^']+';\n/;
  return anchor.test(src) ? src.replace(anchor, (a) => a + line + '\n') : line + '\n' + src;
}

const exists = (p: string) => access(p).then(() => true, () => false);

/** Ensure `names` are present in the `from 'class-validator'` import; return updated source. */
function ensureValidatorImports(src: string, names: string[]): string {
  const re = /import \{([^}]*)\} from 'class-validator';/;
  const m = src.match(re);
  if (!m) return `import { ${names.join(', ')} } from 'class-validator';\n` + src;
  const have = new Set(m[1].split(',').map((s) => s.trim()).filter(Boolean));
  for (const n of names) have.add(n);
  return src.replace(re, `import { ${[...have].sort().join(', ')} } from 'class-validator';`);
}

/**
 * Expose the FK as a plain `<rel>Id` column next to the relation, so a client can
 * link rows through the generated CRUD DTOs. Without this the relation exists on
 * the entity but no endpoint can ever set it.
 */
export function addRelationIdColumn(source: string, rel: Relation): string {
  if (rel.kind !== 'many-to-one') return source;
  const prop = `${rel.name}Id`;
  if (new RegExp(`^\\s*${prop}[?]?:`, 'm').test(source)) return source; // already applied
  const src = ensureTypeormImports(source, ['Column']);
  const decl =
`    @Column({ name: '${fkColumn(rel)}', type: 'uuid', nullable: ${rel.nullable} })
    ${prop}: string;
`;
  const lastBrace = src.lastIndexOf('}');
  return src.slice(0, lastBrace) + decl + src.slice(lastBrace);
}

/**
 * Add the matching `<rel>Id` to the Create DTO (Update extends PartialType of it).
 * Always optional: flows set some links server-side, and the DB's NOT NULL still
 * enforces a required relation.
 */
export function addRelationToDto(source: string, rel: Relation): string {
  if (rel.kind !== 'many-to-one') return source;
  const prop = `${rel.name}Id`;
  if (new RegExp(`^\\s*${prop}[?]?:`, 'm').test(source)) return source; // already applied
  const src = ensureValidatorImports(source, ['IsOptional', 'IsUUID']);
  const decl =
`    @ApiProperty({ required: false })
    @IsOptional()
    @IsUUID()
    ${prop}?: string;
`;
  const lastBrace = src.lastIndexOf('}');
  return src.slice(0, lastBrace) + decl + src.slice(lastBrace);
}

export function addRelationToEntity(source: string, rel: Relation): string {
  if (rel.kind !== 'many-to-one') return source; // only M2O in this plan
  if (new RegExp(`^\\s*${rel.name}: ${rel.target};`, 'm').test(source)) return source; // already applied
  let src = ensureTypeormImports(source, ['ManyToOne', 'JoinColumn']);
  const isSelfRef = new RegExp(`export class ${rel.target} extends`).test(src);
  if (!isSelfRef) src = ensureEntityImport(src, rel.target);

  const prop =
`    @ManyToOne(() => ${rel.target}, { nullable: ${rel.nullable} })
    @JoinColumn({ name: '${fkColumn(rel)}' })
    ${rel.name}: ${rel.target};
`;
  // insert before the final closing brace of the class
  const lastBrace = src.lastIndexOf('}');
  return src.slice(0, lastBrace) + prop + src.slice(lastBrace);
}

export async function applyPlan(plan: BuildPlan, targetDir: string): Promise<void> {
  for (const op of plan.ops) {
    if (op.kind === 'add-service') {
      // add:service overwrites src/generated and skips the src/modules seam, so
      // re-running is safe and picks up any field/type changes in the .weave.
      await exec('pnpm', ['add:service', op.table, ...op.tokens], { cwd: targetDir });
    } else {
      const path = entityFile(targetDir, op.table);
      const src = await readFile(path, 'utf8');
      await writeFile(path, addRelationIdColumn(addRelationToEntity(src, op.rel), op.rel));
      const dto = dtoFile(targetDir, op.table);
      if (await exists(dto)) await writeFile(dto, addRelationToDto(await readFile(dto, 'utf8'), op.rel));
    }
  }
}


export async function applyDocs(
  targetDir: string,
  project: Project,
): Promise<{ docs: { schema: string; schemaFlow: string; flows: { name: string; file: string | null; complexity: string }[]; integrations: string | null } }> {
  const weaveDir = join(targetDir, 'weave');
  await mkdir(weaveDir, { recursive: true });
  await writeFile(join(weaveDir, 'schema.dbml'), emitDbml(project));
  await writeFile(join(weaveDir, 'schema.flow'), emitFlowData(project));

  const flows: { name: string; file: string | null; complexity: string }[] = [];
  for (const raw of project.flows) {
    const f = parseFlow(raw);
    const complexity = classifyFlow(f);
    if (complexity === 'medium') {
      const file = `flow-${kebabName(f.name)}.mmd`;
      await writeFile(join(weaveDir, file), emitFlowMermaid(f));
      flows.push({ name: f.name, file, complexity });
    } else {
      flows.push({ name: f.name, file: null, complexity });
    }
  }

  let integrations: string | null = null;
  const intMermaid = emitIntegrationsMermaid(project);
  if (intMermaid) { integrations = 'integrations.mmd'; await writeFile(join(weaveDir, integrations), intMermaid); }

  const docs = { schema: 'schema.dbml', schemaFlow: 'schema.flow', flows, integrations };
  await writeFile(join(weaveDir, 'docs.json'), JSON.stringify(docs, null, 2));
  return { docs };
}
