import type { Project, Field } from './ast.ts';
import { snake, fkColumn } from './fields.ts';

// weave type -> .flow type; unmapped types (e.g. 'time', 'binary') pass through
// unchanged since the .flow grammar accepts any bare identifier as a type.
const FLOW_TYPE: Record<string, string> = {
  string: 'string', text: 'text', int: 'integer', float: 'decimal', decimal: 'decimal',
  boolean: 'boolean', uuid: 'uuid', date: 'date', timestamp: 'timestamp', json: 'json',
};

function flowType(f: Field): string {
  return FLOW_TYPE[f.type] ?? f.type;
}

function provenanceNote(f: Field): string | undefined {
  if (f.generated) return 'generated';
  if (f.computed) return 'computed';
  if (f.managed) return 'managed';
  if (f.immutable) return 'immutable';
  return undefined;
}

function fieldLine(f: Field, enumsByName: Map<string, string[]>): string {
  const parts: string[] = [f.name];
  if (f.type === 'enum' || f.enumRef) {
    const values = f.enumValues ?? (f.enumRef ? enumsByName.get(f.enumRef) : undefined) ?? [];
    parts.push(`enum [${values.join(', ')}]`);
  } else {
    parts.push(flowType(f));
  }
  if (f.unique) parts.push('unique');
  if (!f.nullable) parts.push('required');
  if (f.default !== undefined) parts.push(`default "${f.default}"`);
  const note = provenanceNote(f);
  if (note) parts.push(`"${note}"`);
  return parts.join(' ');
}

/**
 * Emit the `data { table … rel … }` block that prompt-studio's `.flow`
 * merges into the Data canvas — same AST `emit-dbml.ts` walks, different
 * grammar. One-to-many relations are skipped entirely: weaver always
 * mirrors them as a many-to-one on the target table, which is what emits
 * the edge (verified: `plan.ts`/`apply.ts` never act on one-to-many either).
 */
export function emitFlowData(p: Project): string {
  const enumsByName = new Map(p.enums.map((e) => [e.name, e.values]));
  const lines: string[] = ['data {'];

  for (const t of p.tables) {
    lines.push(`  table ${snake(t.name)} "${t.name}" {`);
    lines.push('    id uuid pk');
    for (const f of t.fields) lines.push(`    ${fieldLine(f, enumsByName)}`);
    for (const r of t.relations) {
      if (r.kind !== 'many-to-one') continue;
      lines.push(`    ${fkColumn(r)} uuid${r.nullable ? '' : ' required'}`);
    }
    lines.push('    created_at timestamp required default "now()"');
    lines.push('    updated_at timestamp required default "now()"');
    lines.push('    deleted_at timestamp');
    lines.push('  }');
  }

  const m2mSeen = new Set<string>();
  for (const t of p.tables) {
    for (const r of t.relations) {
      if (r.kind === 'many-to-one') {
        const onDelete = r.nullable ? 'set-null' : 'restrict';
        lines.push(`  rel ${snake(t.name)}.${fkColumn(r)} -> ${snake(r.target)}.id : many-to-one on_delete ${onDelete}`);
      } else if (r.kind === 'many-to-many') {
        const a = snake(t.name);
        const b = snake(r.target);
        const pairKey = [a, b].sort().join('|');
        if (m2mSeen.has(pairKey)) continue;
        m2mSeen.add(pairKey);
        lines.push(`  rel ${a} <-> ${b} : many-to-many through ${a}_${b}`);
      }
      // one-to-many: skipped — the inverse many-to-one on the target emits it.
    }
  }

  lines.push('}');
  return lines.join('\n') + '\n';
}
